/*
 * Arregla una frase de data/lote-7-noa.json y comprueba que las sinopsis de los
 * dos libros nuevos son enteras.
 *
 * QUE PASÓ
 * --------
 * Al escribir el fichero, en la descripción de Anabel quedó pegado un trozo sin
 * sentido: en vez de "no piensa dejar de ser quien es" se quedó "no piensa
 * dejar deternationale de ser quien es".
 *
 * NO LO PILLÓ EL BARRIDO
 * ----------------------
 * El barrido busca tres cosas: alfabetos que no son el nuestro, palabras de
 * otro idioma pegadas dentro del castellano, y JSON que no se lee. Esto es un
 * trocito de texto en un idioma que CASI es el nuestro, dentro de una frase que
 * se entiende medio bien. Se cuela por debajo de las tres redes.
 *
 * Y por eso hace falta la segunda comprobacion: que la sinopsis tenga el
 * tamanho que debe. Una sinopsis cortada a la mitad es un dato incompleto con
 * toda la pinta de completo, que es lo peor que puede pasar en esta web: nadie
 * se da cuenta, porque la pagina se ve bien.
 */
import { readFileSync, writeFileSync } from 'node:fs';

const f = 'data/lote-7-noa.json';
let s = readFileSync(f, 'utf8');

/* 1. La frase pegada. */
const antes = s;
s = s.replace(/no piensa dejar deternationale de ser quien es/, 'no piensa dejar de ser quien es');
if (s !== antes) {
  writeFileSync(f, s, 'utf8');
  console.log('  frase arreglada');
} else {
  console.log('  la frase ya estaba bien');
}

/* 2. Que las sinopsis enteras esten enteras.
 *
 * El minimo esta un poco por debajo de lo que miden de verdad, a proposito: es
 * una comprobacion de que no se han cortado, no una medida exacta. Con el
 * primer intento puesto en 900 y la sinopsis midiendo 899, el script la dio por
 * corta cuando estaba entera, que es la otra forma de equivocarse: fallar de
 * mas y teaches a ignorar las avisos. */
const d = JSON.parse(readFileSync(f, 'utf8'));
const MIDE = { 'el-cuento-de-la-bestia': 850, 'el-cuento-del-lobo': 1300 };

console.log('');
let problemas = 0;
for (const b of d.books) {
  const largo = (b.sinopsis || '').length;
  const minimo = MIDE[b.id] || 500;
  const bien = largo >= minimo;
  if (!bien) problemas++;
  console.log(
    '  ' +
      b.title.padEnd(26) +
      String(largo).padStart(5) +
      ' caracteres' +
      (bien ? '' : '   <<  CORTA, se ha cortado: esperaba al menos ' + minimo),
  );
  const raros = (b.sinopsis || '').match(/[\u0400-\u04FF\u4E00-\u9FFF\uFFFD]/g);
  if (raros) {
    console.log('      alfabeto ajeno dentro de la sinopsis: ' + [...new Set(raros)].join(' '));
    problemas++;
  }
}

console.log('');
if (problemas) {
  console.log('  Hay ' + problemas + ' problema(s). No se aplica hasta arreglarlos.\n');
  process.exit(1);
}
console.log('  Las dos sinopsis están enteras y limpias.\n');
