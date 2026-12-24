// Printable ASCII punctuation, including spaces only in the length count.
const SPECIAL_CHARACTERS = "!\"#$%&'()*+,-./:;<=>?@[\\]^_`{|}~";

export function checkSignupPassword(password) {
  const characters = Array.from(password);
  return {
    longEnough: characters.length >= 8,
    hasSpecial: characters.some(char => SPECIAL_CHARACTERS.includes(char)),
  };
}
