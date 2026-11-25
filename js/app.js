// Oberfläche der App. Rechnen passiert NICHT hier, sondern in logic.js.

// Die vier Tabs: Kennung (steht in der Adresse, z. B. #kochen) → Überschrift oben
const SEITEN = {
  heute: 'Heute',
  kochen: 'Kochen',
  lebensmittel: 'Lebensmittel',
  einstellungen: 'Einstellungen',
};

const STANDARD_SEITE = 'heute';

function zeigeSeite() {
  const gewuenscht = location.hash.slice(1);
  const seite = gewuenscht in SEITEN ? gewuenscht : STANDARD_SEITE;

  document.querySelectorAll('.seite').forEach((el) => {
    el.hidden = el.dataset.seite !== seite;
  });

  document.querySelectorAll('.tab').forEach((el) => {
    if (el.dataset.tab === seite) {
      el.setAttribute('aria-current', 'page');
    } else {
      el.removeAttribute('aria-current');
    }
  });

  document.getElementById('seitentitel').textContent = SEITEN[seite];
  document.title = `${SEITEN[seite]} – Tracker`;
  window.scrollTo(0, 0);
}

window.addEventListener('hashchange', zeigeSeite);
zeigeSeite();
