/*
 * mover-avisos.mjs — saca los dos comentarios que estan dentro de la plantilla
 * de la ficha de libro y los pone antes de la funcion.
 *
 *   node tools/mover-avisos.mjs
 *
 * POR QUE ESTA HECHO A MANO Y NO CON EL OTRO
 * -----------------------------------------
 * tools/sacar-comentarios.mjs busca bloques de comentario contando lineas que
 * empiezan por barra-asterisco y terminan en asterisco-barra. El problema es que
 * dentro de una plantilla puede haber lineas que parecen un comentario y no lo
 * son: la cabecera de _headers lleva "/assets/*" y "/manifest.webmanifest", y
 * el detector las leia como apertura de bloque y se comia trece lineas de
 * verdad, incluida la clave de seguridad. El fichero dejaba de compilar.
 *
 * Un heuristico que se come la cabecera de un fichero de seguridad no se
 * improvisa, se acota. Aqui van los numeros de linea exactos y solo esos dos.
 *
 * POR QUE SE SACAN LOS DOS ANTES DE MOVER NADA
 * --------------------------------------------
 * Los dos comentarios van al mismo sitio: antes de la funcion. La primera
 * version los movia de uno en uno, de mas abajo a mas arriba, y al meter el
 * segundo antes de la funcion empujaba al primero veinte lineas hacia abajo. Los
 * numeros de linea del primero ya no cuadraban, asi que borro ocho lineas de
 * codigo de verdad: la lista de libros relacionados y la de fuentes. Compilaba
 * casi, y reventaba al pedir la ficha de cualquier libro, que es donde se usa.
 *
 * La leccion es la de siempre: si dos cambios van al mismo sitio, se mide el
 * sitio, se quitan los dos y se meten los dos. Intercalar movimientos sobre los
 * mismos numeros de linea no funciona, por muy de abajo a arriba que se vaya.
 */
import { readFileSync, writeFileSync } from 'node:fs';

const FICHERO = 'tools/build.mjs';
const log = (s) => process.stdout.write(s + '\n');

/* Los dos bloques, en la situacion en la que se comprobo que se publicaban. */
const BLOQUES = [
  { desde: 880, hasta: 887, que: 'notas sobre el final de la ficha' },
  { desde: 916, hasta: 952, que: 'notas sobre los tres estados del aviso' },
];

const ORIGINAL = readFileSync(FICHERO, 'utf8').split('\n');

/* Se comprueba que cada bloque es el que se cree, antes de tocar nada. */
for (const b of BLOQUES) {
  const primera = (ORIGINAL[b.desde - 1] || '').trim();
  const ultima = (ORIGINAL[b.hasta - 1] || '').trim();
  if (!primera.startsWith('/*') || !ultima.endsWith('*/')) {
    log('  L' + b.desde + '-' + b.hasta + ' no es el bloque que se esperaba.');
    log('    principio: ' + primera.slice(0, 60));
    log('    final:    ' + ultima.slice(0, 60));
    log('    No se toca nada. Las lineas habran cambiado: mira de nuevo.');
    process.exit(1);
  }
  b.trozo = ORIGINAL.slice(b.desde - 1, b.hasta);
  log('  L' + b.desde + '-' + b.hasta + '  ' + b.trozo.length + ' linea(s)  ' + b.que);
}

/* Primero se guardan los trozos. Luego se quitan TODOS, de mas abajo a mas
   arriba, que si no los numeros de linea de arriba no se tocan. */
const lineas = [...ORIGINAL];
for (const b of [...BLOQUES].sort((x, y) => y.desde - x.desde)) {
  lineas.splice(b.desde - 1, b.hasta - b.desde + 1);
}

/* Y solo despues se meten, ya uno detras de otro, en el sitio definitivo. */
let iFuncion = lineas.findIndex((l) => /^function bookPage\b/.test(l));
if (iFuncion < 0) {
  log('  no encuentro function bookPage');
  process.exit(1);
}
log('  los dos van antes de L' + (iFuncion + 1) + ': ' + lineas[iFuncion].trim());

for (const b of BLOQUES) {
  lineas.splice(iFuncion, 0, ...b.trozo, '');
  iFuncion += b.trozo.length + 1;
}

/* Cada bloque deja detras una linea en blanco, que es lo que hacia antes de
   meterse: despues del de la 887 habia una, y despues del de la 952 otra. Asi
   que el fichero crece en una linea por bloque, ni una mas ni una menos. */
const esperado = ORIGINAL.length + BLOQUES.length;
if (lineas.length !== esperado) {
  log('  el numero de lineas no cuadra: ' + esperado + ' esperadas, ' + lineas.length + ' obtenidas');
  log('    No se escribe. Faltaria o sobraria un trozo.');
  process.exit(1);
}

writeFileSync(FICHERO, lineas.join('\n'), 'utf8');
log('');
log('  Movidos. Ahora, en este orden:');
log('    node --check tools/build.mjs');
log('    npm run build');
log('    node tools/comproba-comentarios-publicados.mjs');
log('');
