/*
 * Quentin Unchained Forge — Copyright (C) 2026 Quentin Dumont
 *
 * Ce programme est un logiciel libre : vous pouvez le redistribuer et/ou le
 * modifier selon les termes de la GNU General Public License telle que publiée
 * par la Free Software Foundation, soit la version 3, soit (à votre choix)
 * toute version ultérieure. Il est distribué SANS AUCUNE GARANTIE.
 * Voir le fichier LICENSE ou <https://www.gnu.org/licenses/>.
 */

// File d'attente des chargements de detail de message.
//
// Sans elle, chaque message assistant lance sa requete des son rendu : une
// conversation longue en declenche des dizaines d'un coup, le navigateur les
// met en file par six et le backend (un seul worker) les traite une par une.
//
// Deux regles ici :
//   - deux requetes au plus en parallele, pour laisser le backend respirer ;
//   - dernier inscrit, premier servi : les messages s'inscrivant de haut en
//     bas, les plus recents passent devant. Le haut de la conversation se
//     charge ensuite, pendant qu'on travaille.

const MAX_PARALLEL = 2;
const pending = [];
let running = 0;

function pump() {
  while (running < MAX_PARALLEL && pending.length) {
    const job = pending.pop();
    running += 1;
    Promise.resolve()
      .then(job)
      .catch(() => {})
      .then(() => {
        running -= 1;
        pump();
      });
  }
}

export function enqueueDetail(job) {
  pending.push(job);
  pump();
}
