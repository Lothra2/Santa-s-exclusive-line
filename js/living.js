// Contenido "vivo": fiesta de cumpleaños y noticias diarias del taller. Sin dependencias, para poder usarlo también desde scripts.

export const KID_NAME = { sophie: 'Sophie', alana: 'Alana' };

// Guion de la fiesta. who: stripe | scarf | green | santa | coro (los tres juntos)
export function bdayLines(name, turns, late = false) {
  const L = {
    sorpresa: ['stripe', '¡Sorpresaaa! ¡Hoy es un día muy, muy especial en el Polo Norte!'],
    quien: ['scarf', `¡Hoy cumple años la niña más valiente del mundo! ¡${name}!`],
    edad: ['green', `¡${name} cumple ${turns} años! Tenemos una torta gigante y mil globos para ti.`],
    cantar: ['stripe', '¡Vamos a cantarte todos juntos!'],
    cancion: ['coro', 'Cumpleaños feliz, cumpleaños feliz. Te deseamos todos, cumpleaños feliz.'],
    deseo: ['scarf', 'Ahora pide un deseo en tu corazón, y sopla las velitas.'],
    animo: ['green', '¡Sopla fuerte! ¡Tú puedes!'],
    logro: ['green', '¡Lo lograste! Tu deseo ya va volando hacia el cielo del Polo Norte.'],
    feliz: ['coro', `¡Feliz cumpleaños, ${name}! ¡Te queremos muchísimo!`],
    santa: ['santa', `¡Jo, jo, jo! ${name}, Santa tiene un mensaje muy especial para ti.`],
  };
  if (late) { // si entra uno o dos días después del cumpleaños
    L.sorpresa = ['stripe', '¡Sorpresaaa! ¡Nos quedamos esperándote para celebrar tu cumpleaños!'];
    L.quien = ['scarf', `¡La niña más valiente del mundo cumplió años! ¡${name}!`];
    L.edad = ['green', `¡${name} cumplió ${turns} años! Te guardamos la torta gigante y los globos.`];
  }
  return L;
}

// Noticias del taller: una por día, con el objeto que aparece sobre la chimenea
export const NEWS = [
  { prop: 'cookies', elf: 'stripe', es: '{stripe} se comió tres galletas del plato de Santa y dice que fue Rudolph.' },
  { prop: 'cocoa', elf: 'scarf', es: '{scarf} se tomó cinco chocolates calientes para quitarse el frío.' },
  { prop: 'train', elf: 'green', es: 'Estamos armando un trencito nuevo y todavía le falta una ruedita.' },
  { prop: 'teddy', elf: 'stripe', es: 'Estamos cosiendo un osito de peluche con las orejas más grandes del mundo.' },
  { prop: 'paint', elf: 'scarf', es: 'Pintamos trompos de colores y uno quedó con lunares morados.' },
  { prop: 'candy', elf: 'green', es: 'Los bastones de caramelo salieron rayados rojo y blanco. ¡Perfectos!' },
  { prop: 'letters', elf: 'stripe', es: 'Hoy llegaron mil cartas de niños de todo el mundo a la oficina de Santa.' },
  { prop: 'snowman', elf: 'scarf', es: 'Hicimos un muñeco de nieve con una bufanda a cuadros muy elegante.' },
  { prop: 'musicbox', elf: 'green', es: 'Santa prueba una cajita de música que toca Noche de Paz.' },
  { prop: 'gift', elf: 'stripe', es: 'Envolvimos tantos regalos que nos quedamos sin papel brillante.' },
  { prop: 'cookies', elf: 'green', es: 'La Señora Claus horneó galletas de jengibre y todo el taller huele a canela.' },
  { prop: 'cocoa', elf: 'stripe', es: 'Hoy hay chocolate caliente con malvaviscos para todos los elfos.' },
  { prop: 'train', elf: 'scarf', es: 'El trencito ya da la vuelta completa al taller. ¡Chuchú!' },
  { prop: 'teddy', elf: 'green', es: 'Al osito le pusimos un lazo rojo y ya parece parte de la familia.' },
  { prop: 'paint', elf: 'stripe', es: '{green} se llenó de pintura verde y parece un duende del bosque.' },
  { prop: 'candy', elf: 'scarf', es: 'Rudolph se comió un bastón de caramelo y ahora su nariz huele a menta.' },
  { prop: 'letters', elf: 'green', es: 'Santa leyó cartas toda la tarde y se rió muchísimo con una.' },
  { prop: 'snowman', elf: 'stripe', es: 'El muñeco de nieve se puso un gorro de elfo y no se lo quiere quitar.' },
  { prop: 'musicbox', elf: 'scarf', es: 'Los renos practicaron villancicos y Rudolph desafinó un poquito.' },
  { prop: 'gift', elf: 'green', es: '{green} envolvió un regalo con tanta cinta que parecía una momia.' },
  { prop: 'cookies', elf: 'scarf', es: 'Contamos las galletas y faltan cuatro. Todos miran a {stripe}.' },
  { prop: 'cocoa', elf: 'green', es: 'Se nos derramó el chocolate y quedó una huella de elfo en el piso.' },
  { prop: 'train', elf: 'stripe', es: '{stripe} se subió al trencito y se fue directo contra el árbol.' },
  { prop: 'teddy', elf: 'scarf', es: 'Un osito se escapó de la fábrica y lo encontramos durmiendo en una caja.' },
  { prop: 'paint', elf: 'green', es: 'Hoy pintamos estrellas doradas para el árbol de Santa.' },
  { prop: 'candy', elf: 'stripe', es: 'Hicimos una montaña de bastones de caramelo para repartir.' },
  { prop: 'letters', elf: 'scarf', es: 'Llegó una carta desde un país muy lejano con el dibujo de un reno.' },
  { prop: 'snowman', elf: 'green', es: 'Hoy nevó tanto que el muñeco de nieve nos llega a la cintura.' },
  { prop: 'musicbox', elf: 'stripe', es: 'Ensayamos un villancico con cascabeles y sonó precioso.' },
  { prop: 'gift', elf: 'scarf', es: 'Cada regalo lleva un lacito y una estrellita. ¡Qué orgullo!' },
];

// Día del año (0..365) a partir de 'YYYY-MM-DD'
export function dayIndex(dateStr) {
  const [y, m, d] = dateStr.split('-').map(Number);
  return Math.floor((Date.UTC(y, m - 1, d) - Date.UTC(y, 0, 0)) / 86400000);
}
export function newsOfDay(dateStr) { return NEWS[dayIndex(dateStr) % NEWS.length]; }

export function daysBetween(a, b) {
  const [y1, m1, d1] = a.split('-').map(Number), [y2, m2, d2] = b.split('-').map(Number);
  return Math.round((Date.UTC(y2, m2 - 1, d2) - Date.UTC(y1, m1 - 1, d1)) / 86400000);
}

// Parte la frase en pedazos cortos para mostrarlos de a uno en los globos de diálogo
export function chunkSentences(text, maxWords = 12) {
  const parts = String(text).replace(/\s+/g, ' ').trim().split(/(?<=[.!?…])\s+/).filter(Boolean);
  const out = [];
  for (const p of parts) {
    const last = out[out.length - 1];
    if (last && last.split(' ').length + p.split(' ').length <= maxWords) out[out.length - 1] = `${last} ${p}`; else out.push(p);
  }
  return out;
}

// El gran sueño de los elfos: para cuando los elfos de la casa no se movieron
export const SLEEP_LINES = {
  santa: ['santa', 'Shhh… ¡Jo, jo, jo, bajito! Mis elfos trabajaron tantísimo que cayeron en un sueño profundo. Por eso no se movieron de su lugar ni hicieron travesuras. ¿Me ayudas a despertarlos? Toca la campana mágica.'],
  bostezo: ['stripe', '¡Uaaah! ¡Qué sueño tan profundo! ¿Cuánto tiempo dormimos?'],
  cansados: ['scarf', 'Es que trabajamos muchísimo envolviendo regalos. Quedamos tan cansados como papá cuando trabaja mucho.'],
  perdon: ['green', 'Por eso no pudimos hacer travesuras. ¡Perdón por dejarte esperando!'],
  energia: ['coro', '¡Pero ya recargamos toda la energía! ¡Prepárate, que vuelven las travesuras!'],
};
