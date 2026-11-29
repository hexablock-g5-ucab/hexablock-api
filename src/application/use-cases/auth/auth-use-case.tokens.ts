/** Injection tokens of the auth use cases, so callers depend on `UseCase<I, O>` only. */
export const REGISTER_USER_USE_CASE = Symbol('RegisterUserUseCase');
export const LOGIN_USE_CASE = Symbol('LoginUseCase');
export const READ_PROFILE_USE_CASE = Symbol('ReadProfileUseCase');
