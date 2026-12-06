export type LoginFieldErrors = {
  email?: string;
  password?: string;
};

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function validateLoginInput(
  email: string,
  password: string,
): LoginFieldErrors | null {
  const errors: LoginFieldErrors = {};
  const trimmedEmail = email.trim();

  if (!trimmedEmail) {
    errors.email = "Bitte eine E-Mail-Adresse eingeben.";
  } else if (!EMAIL_PATTERN.test(trimmedEmail)) {
    errors.email = "Die E-Mail-Adresse ist ungültig.";
  }

  if (!password) {
    errors.password = "Bitte ein Passwort eingeben.";
  }

  return Object.keys(errors).length > 0 ? errors : null;
}
