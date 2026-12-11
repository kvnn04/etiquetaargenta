import { describe, expect, it } from 'vitest';
import { MIN_PASSWORD_LENGTH, validateNewPassword } from '@/lib/auth/password';

describe('validateNewPassword', () => {
  it('rechaza contraseñas cortas', () => {
    const errors = validateNewPassword('1234567', '1234567');
    expect(errors.password).toContain(String(MIN_PASSWORD_LENGTH));
    expect(errors.confirm).toBeUndefined();
  });

  it('rechaza cuando la repetición no coincide', () => {
    const errors = validateNewPassword('unaClaveSegura', 'otraClaveSegura');
    expect(errors.password).toBeUndefined();
    expect(errors.confirm).toBe('Las contraseñas no coinciden.');
  });

  it('acepta una contraseña válida y repetida', () => {
    expect(validateNewPassword('unaClaveSegura', 'unaClaveSegura')).toEqual({});
  });
});
