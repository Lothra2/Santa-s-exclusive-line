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

// Libro de la Bondad: Santa celebra que Sophie regaló sus juguetes
export const KIND_LINES = {
  intro: ['santa', '¡Jo, jo, jo! Sophie, espera, espera. Tengo abierto mi Libro de la Bondad, y hoy se escribió solita una página nueva. ¡Tiene tu nombre!'],
  page: ['santa', 'Sophie tenía juguetes muy lindos. Y en vez de guardarlos, se los regaló a unos niños en la calle que no tenían. Los niños saltaron de felicidad, y le dieron unos abrazos enormes.'],
  meaning: ['santa', '¿Sabes qué es lo más navideño que existe? No es la nieve, ni los regalos. Es regalar algo tuyo para que otro sonría. Eso hiciste tú, Sophie. Ese es el verdadero espíritu de la Navidad.'],
  star: ['santa', 'Por eso te ganaste una estrella muy especial: la Estrella del Corazón Grande. No se la doy a cualquiera. ¡Estoy muy orgulloso de ti!'],
  coro: ['coro', '¡Bravo, Sophie! ¡Tienes un corazón gigante!'],
};
export const KIND_PAGE_TITLE = '📖 Libro de la Bondad';

// Extras del cumpleaños: claves `${kid}${edad}`
export const BDAY_EXTRA = {
  alana5: {
    corazones: ['scarf', 'Alana, vimos tu cartita con corazones verde, azul y rojo. ¡Uno para cada uno de nosotros! No hay nada que perdonar. ¡Te queremos un montón!'],
    letter: 'Querida Alana: hoy cumples cinco años. ¡Cinco! Mira tu mano: tiene cinco deditos. Ya tienes una mano entera, y eso quiere decir que ya eres una niña grande. Desde el Polo Norte te he estado mirando, y he visto que cada día te portas mejor. ¡Estoy muy orgulloso de ti! Las niñas grandes tienen un superpoder secreto: escuchan a papá y a mamá a la primera. Cada vez que papá o mamá te piden algo y lo haces enseguida, en el Polo Norte suena una campanita. ¡Quiero escuchar muchas campanitas este año! Feliz cumpleaños, mi niña grande. Te quiere mucho, Santa. ¡Jo, jo, jo!',
    medal: '🏅 Medalla de Niña Grande',
    star: '🏅 Medalla de Niña Grande: cumplió 5 años, se porta cada día mejor y escucha a papá y mamá a la primera',
  },
};

// Cacería de Unicornios: una pista por noche, del 21 al 24 de diciembre
export const HUNT_START = '2026-12-21';
export const HUNT_INTRO = ['stripe', '¡Atención, Cazadora de Unicornios! Los unicornios de verdad viven escondidos en el cielo. Con tu telescopio y nuestras pistas, cada noche vamos a encontrar una parte. ¿Lista?'];
export const HUNT_CLOUDY = ['green', 'No importa. A los unicornios también les gusta esconderse detrás de las nubes. Dibuja en un papel cómo crees que es el unicornio del cielo, y esa parte se enciende igual.'];
export const HUNT_WAIT = ['stripe', '¡Misión de hoy cumplida! Mañana te tenemos otra pista. ¡A descansar, cazadora!'];
export const HUNT = [
  { title: 'El cinturón del cazador', part: 'la cabeza', target: 'belt',
    clue: ['scarf', 'Primera pista: busca tres estrellas brillantes en fila, muy juntitas. Es el cinturón de Orión, el gran cazador del cielo. Los unicornios siempre se esconden cerca de él. Mira hacia donde sale el sol.'],
    found: ['coro', '¡Lo encontraste! ¡Se encendió la cabeza del unicornio!'],
    dad: 'Hacia el este, a media altura, desde las 8 pm. Las tres estrellas del cinturón de Orión se ven casi en vertical.' },
  { title: 'La lámpara del unicornio', part: 'el cuello', target: 'sirius',
    clue: ['green', 'Segunda pista: sigue las tres estrellas del cinturón como si fueran una flecha. Llegarás a Sirio, la estrella más brillante de todo el cielo. Es la lámpara que el unicornio deja prendida de noche.'],
    found: ['coro', '¡Increíble! ¡Ya brilla el cuello del unicornio!'],
    dad: 'Sirio queda debajo del cinturón, hacia el este sureste. Desde las 8:30 pm ya está alta. Es la estrella más brillante del cielo.' },
  { title: 'La casa del unicornio', part: 'el cuerpo', target: 'triangle',
    clue: ['stripe', 'Tercera pista: busca tres estrellas que forman un triángulo gigante. Sirio, la estrella rojiza de Orión, y otra que se llama Procyon. ¡La casa del unicornio está justo ahí! Mira adentro con tu telescopio.'],
    found: ['coro', '¡Sííí! ¡Se encendió el cuerpo del unicornio!'],
    dad: 'Triángulo de Invierno: Betelgeuse, la rojiza de Orión, más Sirio y Procyon. Procyon sale más tarde y baja hacia el este: mejor desde las 9 pm. Adentro está la constelación del Unicornio.' },
  { title: 'El árbol de Navidad del unicornio', part: 'las patas', target: 'tree',
    clue: ['scarf', 'Última pista, la más secreta: el unicornio tiene su propio árbol de Navidad hecho de estrellas. Se llama el Cúmulo del Árbol de Navidad. Pídele a papá que te ayude a apuntar el telescopio entre la estrella rojiza y Procyon.'],
    found: ['coro', '¡Lo lograste! ¡El unicornio del cielo está completo! ¡Eres una Cazadora de Unicornios de verdad!'],
    dad: 'NGC 2264, el Cúmulo del Árbol de Navidad, en la constelación del Unicornio. Queda un poco al norte de la línea entre Betelgeuse y Procyon, más cerca de Betelgeuse. Con luz de ciudad es difícil: si ve estrellitas en esa zona, vale.' },
];

// La despedida de los elfos: última noche de travesuras antes del 24
export const BYE_LINES = {
  intro: ['stripe', '¡Hola, hola! Hoy es un día muy especial. Es nuestra última noche de travesuras en tu casa. Mañana llegan el Niño Dios y Santa, y nosotros volamos de regreso al Polo Norte.'],
  album: ['scarf', 'Antes de irnos, abrimos nuestro álbum de recuerdos. ¡Miren todo lo que vivimos juntos!'],
  promesas: ['green', 'Ahora, antes de irnos, queremos pedirles tres cosas muy importantes. Toquen cada corazón para prometerlo.'],
  regalo: ['scarf', 'Les dejamos un regalito: el Corazón de los Elfos. Cuando lo vean, sabrán que las estamos mirando desde el Polo Norte, y que las queremos muchísimo.'],
  extrano: ['stripe', 'No estén tristes. Las vamos a extrañar, pero el próximo diciembre volvemos con más travesuras.'],
  coro: ['coro', '¡Gracias por este diciembre tan mágico! ¡Las queremos! ¡Feliz Navidad!'],
};
export const BYE_ALBUM = [
  { pic: '✍️', cap: 'El día de nuestros nombres', bg: '#ffd23f', line: ['green', 'El día que nos pusieron nombre. ¡Fue el mejor regalo que nos han dado!'] },
  { pic: '🤪', cap: 'Nuestras travesuras', bg: '#f06aa0', line: ['stripe', 'Todas nuestras travesuras en tu casa. ¡Cómo nos reímos!'] },
  { pic: '😴', cap: 'El gran sueño', bg: '#4a8ad8', line: ['scarf', 'La vez que nos quedamos dormidos de tanto trabajar, y nos despertaste con la campana.'] },
  { pic: '🎂', cap: 'Alana cumplió 5', bg: '#9a5cd8', line: ['green', 'El cumpleaños de Alana, con sus cinco velitas. ¡Ya es una niña grande!'] },
  { pic: '🧸', cap: 'El corazón de Sophie', bg: '#e03a3a', line: ['stripe', 'Cuando Sophie regaló sus juguetes a otros niños. Santa lo escribió en su Libro de la Bondad.'] },
  { pic: '🔭', cap: 'Cazadoras de unicornios', bg: '#43b047', line: ['scarf', 'Y la Cacería de Unicornios con el telescopio. ¡Qué cazadoras tan valientes!'] },
];
export const BYE_PROMISES = [
  { txt: 'Portarme bien', line: ['scarf', '¡Prometido! Portarse bien, también cuando nadie está mirando.'] },
  { txt: 'Compartir muchísimo', line: ['stripe', '¡Prometido! Compartir es la magia más grande de la Navidad.'] },
  { txt: 'Escuchar a papá y mamá', line: ['green', '¡Prometido! Papá y mamá son los mejores ayudantes de Santa.'] },
];
