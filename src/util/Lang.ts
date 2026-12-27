const es: Record<string, string> = {
  Beard: "Barba", Build: "Complexión", Creator: "Creador", Disable: "No", Enable: "Sí",
  Favorite: "Favorito", "Favorite Color": "Color favorito", Features: "Rasgos", Female: "Mujer",
  Flipped: "Invertido", Gender: "Sexo", "Hair Flip": "Invertir peinado", Height: "Altura",
  Male: "Hombre", Mole: "Lunar", Mustache: "Bigote", Name: "Nombre", Position: "Posición",
  Rotation: "Rotación", Scale: "Tamaño", Shape: "Forma", Spacing: "Separación", Type: "Tipo",
  Unflipped: "Normal", "Name is empty": "Falta el nombre", "Name is too long": "Nombre demasiado largo",
  "Name is too short": "Nombre demasiado corto", "Creator name is empty": "Falta el nombre del creador",
  "Creator name is too long": "Nombre del creador demasiado largo",
  Face: "Cara", Hair: "Peinado", Eyebrows: "Cejas", Eyes: "Ojos", Nose: "Nariz", Mouth: "Boca",
  "Facial hair": "Vello facial", Glasses: "Gafas", Body: "Cuerpo", Profile: "Perfil",
  Birthday: "Cumpleaños", Month: "Mes", Day: "Día", "Allow mingling": "Permitir paseos"
};
export const _ = () => (text: string, ...args: unknown[]) => {
  const label = document.documentElement.lang === "es" ? es[text] ?? text : text;
  return label.replace(/%(\d+)/g, (_, n) => String(args[Number(n) - 1]));
};
