import { readdirSync, readFileSync } from 'node:fs';
import { join, posix, relative } from 'node:path';

/** AGENTS.md: domain and application stay free of Nest, Prisma, bcrypt, JWT and Passport libraries. */
const ROOT = join(__dirname, '..', '..');
const GUARDED_LAYERS = ['src/domain', 'src/application'];
const FORBIDDEN = [
  '@nestjs',
  '@prisma/client',
  'bcrypt',
  'jsonwebtoken',
  'passport',
  'passport-jwt',
];

/** AGENTS.md: only this folder imports `@prisma/client`. */
const PRISMA_FOLDER = 'src/infrastructure/prisma';

/** harness/rules/architecture_boundary.md: layers an inner layer must not import. */
const OUTER_LAYERS: Record<string, string[]> = {
  'src/domain': [
    'src/application',
    'src/infrastructure',
    'src/interfaces',
    'src/modules',
  ],
  'src/application': ['src/infrastructure', 'src/interfaces', 'src/modules'],
};

/** Matches `from 'x'`, `import 'x'`, `import('x')` and `require('x')`. */
const IMPORT_PATTERN = /\b(?:from|import|require)\s*\(?\s*['"]([^'"]+)['"]/g;

function importedModules(source: string): string[] {
  return [...source.matchAll(IMPORT_PATTERN)].map((m) => m[1]);
}

function isForbidden(specifier: string): boolean {
  return FORBIDDEN.some(
    (name) => specifier === name || specifier.startsWith(`${name}/`),
  );
}

function tsFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return tsFiles(path);
    return entry.name.endsWith('.ts') ? [path] : [];
  });
}

function repoPath(file: string): string {
  return relative(ROOT, file).replaceAll('\\', '/');
}

/** Relative imports of `file` (a repo-relative path) that reach an outer layer. */
function outwardImports(file: string, source: string): string[] {
  const layer = GUARDED_LAYERS.find((name) => file.startsWith(`${name}/`));
  const outer = layer ? OUTER_LAYERS[layer] : [];
  return importedModules(source).filter((specifier) => {
    if (!specifier.startsWith('.')) return false;
    const target = posix.join(posix.dirname(file), specifier);
    return outer.some(
      (name) => target === name || target.startsWith(`${name}/`),
    );
  });
}

function violations(): Map<string, string[]> {
  const found = new Map<string, string[]>();
  for (const layer of GUARDED_LAYERS) {
    for (const file of tsFiles(join(ROOT, layer))) {
      const bad = importedModules(readFileSync(file, 'utf8')).filter(
        isForbidden,
      );
      if (bad.length > 0) {
        found.set(repoPath(file), bad);
      }
    }
  }
  return found;
}

describe('Layer boundaries', () => {
  it('should_detect_forbidden_module_when_imported_in_any_syntax', () => {
    // Arrange
    const source = [
      "import { Injectable } from '@nestjs/common';",
      "import type { User } from '@prisma/client';",
      "import * as bcrypt from 'bcrypt';",
      "const jwt = require('jsonwebtoken');",
      "const lazy = await import('@nestjs/jwt');",
      "export { Module } from '@nestjs/core';",
      "import { normalizeEmail } from '../../domain/users/email';",
      "import { something } from 'bcryptjs-not-listed';",
      "import { Strategy } from 'passport-jwt';",
      "import passport from 'passport';",
    ].join('\n');

    // Act
    const bad = importedModules(source).filter(isForbidden);

    // Assert
    expect(bad).toEqual([
      '@nestjs/common',
      '@prisma/client',
      'bcrypt',
      'jsonwebtoken',
      '@nestjs/jwt',
      '@nestjs/core',
      'passport-jwt',
      'passport',
    ]);
  });

  it('should_find_no_framework_imports_when_scanning_domain_and_application', () => {
    // Act
    const found = violations();

    // Assert
    expect([...found.entries()]).toEqual([]);
  });

  it('should_detect_outward_import_when_relative_path_leaves_the_layer', () => {
    // Arrange
    const domainSource = [
      "import a from '../../application/ports/user-repository.port';",
      "import b from '../../infrastructure/prisma/prisma.service';",
      "export { c } from '../../interfaces/http/auth/auth.dto';",
      "const d = await import('../../modules');",
      "import e from './email';",
      "import f from '../games/supported-games';",
      "import g from '@nestjs/common';",
    ].join('\n');
    const applicationSource = [
      "import a from '../../../domain/users/user';",
      "import b from '../../ports/token-service.port';",
      "import c from '../../../infrastructure/security/jwt';",
      "import d from '../../../interfaces/http/auth/auth.dto';",
      "const e = require('../../../modules/auth.module');",
      "import f from '../../../../test/helpers/fake-token-service';",
    ].join('\n');

    // Act
    const fromDomain = outwardImports('src/domain/users/x.ts', domainSource);
    const fromApplication = outwardImports(
      'src/application/use-cases/auth/x.ts',
      applicationSource,
    );

    // Assert
    expect(fromDomain).toEqual([
      '../../application/ports/user-repository.port',
      '../../infrastructure/prisma/prisma.service',
      '../../interfaces/http/auth/auth.dto',
      '../../modules',
    ]);
    expect(fromApplication).toEqual([
      '../../../infrastructure/security/jwt',
      '../../../interfaces/http/auth/auth.dto',
      '../../../modules/auth.module',
    ]);
  });

  it('should_import_prisma_client_only_in_infrastructure_prisma_when_scanning_src', () => {
    // Act
    const found = tsFiles(join(ROOT, 'src'))
      .map(repoPath)
      .filter((file) => !file.startsWith(`${PRISMA_FOLDER}/`))
      .filter((file) =>
        importedModules(readFileSync(join(ROOT, file), 'utf8')).some(
          (specifier) =>
            specifier === '@prisma/client' ||
            specifier.startsWith('@prisma/client/'),
        ),
      );

    // Assert
    expect(found).toEqual([]);
  });

  it('should_find_no_outward_imports_when_scanning_domain_and_application', () => {
    // Act
    const found = GUARDED_LAYERS.flatMap((layer) =>
      tsFiles(join(ROOT, layer)),
    ).flatMap((file) =>
      outwardImports(repoPath(file), readFileSync(file, 'utf8')).map(
        (specifier) => `${repoPath(file)} -> ${specifier}`,
      ),
    );

    // Assert
    expect(found).toEqual([]);
  });
});
