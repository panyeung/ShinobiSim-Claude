export const cleanName = (name: string, fallback: string): string => {
  const text = name.replace(/[\p{Cc}\u202a-\u202e\u2066-\u2069]/gu, '').trim().slice(0, 40);
  return text === '' ? fallback : text;
};

export const setNameOf = (name: string): string => cleanName(name, '模组组合');
