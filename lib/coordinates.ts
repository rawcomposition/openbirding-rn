const NUMBER = /[+-]?\d+(?:\.\d+)?/g;

function toDecimalDegrees(tokens: string[] | null): number | null {
  if (!tokens || tokens.length === 0 || tokens.length > 3) return null;
  const [degrees, minutes = 0, seconds = 0] = tokens.map(Number);

  if (tokens.slice(0, -1).some((token) => token.includes("."))) return null;
  if (tokens.slice(1).some((token) => /^[+-]/.test(token))) return null;
  if (minutes >= 60 || seconds >= 60) return null;

  const value = Math.abs(degrees) + minutes / 60 + seconds / 3600;
  return tokens[0].startsWith("-") ? -value : value;
}

export function parseCoordinates(input: string): { lat: number; lng: number } | null {
  const text = input
    .trim()
    .toUpperCase()
    .replace(/[′’‘]/g, "'")
    .replace(/[″”“]/g, '"')
    .replace(/[º˚]/g, "°")
    .replace(/−/g, "-");
  if (!/^[\d\s.,+\-°'"NSEW]+$/.test(text)) return null;

  const letters = text.match(/[NSEW]/g) ?? [];
  let halves: [string[] | null, string[] | null];

  if (letters.length === 2) {
    const splitAt = /^[NSEW]/.test(text) ? text.indexOf(letters[1], 1) : text.indexOf(letters[0]) + 1;
    halves = [text.slice(0, splitAt).match(NUMBER), text.slice(splitAt).match(NUMBER)];
  } else if (letters.length === 0) {
    const commaParts = text.split(",");
    if (commaParts.length === 2) {
      halves = [commaParts[0].match(NUMBER), commaParts[1].match(NUMBER)];
    } else {
      const tokens = text.match(NUMBER) ?? [];
      if (tokens.length === 0 || tokens.length % 2 !== 0) return null;
      halves = [tokens.slice(0, tokens.length / 2), tokens.slice(tokens.length / 2)];
    }
  } else {
    return null;
  }

  const first = toDecimalDegrees(halves[0]);
  const second = toDecimalDegrees(halves[1]);
  if (first === null || second === null) return null;

  let lat = first;
  let lng = second;
  if (letters.length === 2) {
    const [firstLetter, secondLetter] = letters;
    const firstIsLat = firstLetter === "N" || firstLetter === "S";
    const secondIsLat = secondLetter === "N" || secondLetter === "S";
    if (firstIsLat === secondIsLat) return null;
    const signed = (value: number, letter: string) =>
      letter === "S" || letter === "W" ? -Math.abs(value) : Math.abs(value);
    lat = firstIsLat ? signed(first, firstLetter) : signed(second, secondLetter);
    lng = firstIsLat ? signed(second, secondLetter) : signed(first, firstLetter);
  }

  if (Math.abs(lat) > 90 || Math.abs(lng) > 180) return null;
  const round = (value: number) => Math.round(value * 1e6) / 1e6 || 0;
  return { lat: round(lat), lng: round(lng) };
}
