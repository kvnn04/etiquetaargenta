/** Reglas mínimas de contraseña, compartidas por registro y cambio. */
export const MIN_PASSWORD_LENGTH = 8;

export interface PasswordValidationErrors {
  password?: string;
  confirm?: string;
}

/** Valida una contraseña nueva y su repetición. */
export function validateNewPassword(
  password: string,
  confirm: string,
): PasswordValidationErrors {
  const errors: PasswordValidationErrors = {};
  if (password.length < MIN_PASSWORD_LENGTH) {
    errors.password = `Usá al menos ${MIN_PASSWORD_LENGTH} caracteres.`;
  }
  if (confirm !== password) {
    errors.confirm = 'Las contraseñas no coinciden.';
  }
  return errors;
}
