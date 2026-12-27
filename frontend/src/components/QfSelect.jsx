/*
 * Quentin Unchained Forge — Copyright (C) 2026 Quentin Dumont
 *
 * Ce programme est un logiciel libre : vous pouvez le redistribuer et/ou le
 * modifier selon les termes de la GNU General Public License telle que publiée
 * par la Free Software Foundation, soit la version 3, soit (à votre choix)
 * toute version ultérieure. Il est distribué SANS AUCUNE GARANTIE.
 * Voir le fichier LICENSE ou <https://www.gnu.org/licenses/>.
 */
import React, { useCallback, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Check, ChevronDown } from "lucide-react";

/**
 * Liste deroulante au style du menu « + » : bouton qf-pill + menu qf-menu.
 * Remplace un <select> natif (dont le menu est celui du systeme) sans changer
 * ni les valeurs, ni l'ordre, ni les libelles, ni les data-testid.
 * Clavier : fleches haut/bas, Entree pour choisir, Echap pour fermer.
 */
function QfSelect({
  id,
  value,
  options,
  onChange,
  testid,
  ariaLabel,
  title,
  pillClass = "qf-pill",
  menuClass = "",
  children,
}) {
  const [open, setOpen] = useState(false);
  const [hi, setHi] = useState(0);
  const wrapRef = useRef(null);
  const menuRef = useRef(null);
  const [pos, setPos] = useState(null);
  const current = options.find((o) => o.v === value);
  const selectedIndex = Math.max(
    0,
    options.findIndex((o) => o.v === value)
  );

  /* Position relevee sur le bouton a chaque ouverture, puis au defilement et
     au redimensionnement. Le menu part dans un portail vers document.body :
     aucun conteneur a `overflow` ne peut le rogner. Il s'ouvre sous le bouton
     s'il y a la place, au-dessus sinon, et se recale pour rester entierement
     visible plutot que d'etre coupe. */
  const place = useCallback(() => {
    const el = wrapRef.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    if (r.bottom < 0 || r.top > vh || r.right < 0 || r.left > vw) {
      setOpen(false);
      return;
    }
    const gap = 10;
    const edge = 8;
    const below = vh - r.bottom - gap - edge;
    const above = r.top - gap - edge;
    const up = below < Math.min(320, above);
    const room = Math.max(140, Math.min(320, up ? above : below));
    const w = menuRef.current?.offsetWidth || r.width;
    const left = Math.round(
      Math.max(edge, Math.min(r.left, vw - w - edge))
    );
    const next = {
      position: "fixed",
      left,
      top: up ? undefined : Math.round(Math.min(r.bottom + gap, vh - edge)),
      bottom: up ? Math.round(vh - r.top + gap) : undefined,
      maxHeight: Math.round(room),
      "--qf-menu-anchor-w": `${Math.round(r.width)}px`,
    };
    /* Comparaison avant ecriture : le ResizeObserver rappelle `place` a chaque
       changement de taille du menu, dont celui provoque par `maxHeight`. Sans
       ce garde-fou la paire observateur/etat bouclerait. */
    setPos((prev) => {
      if (
        prev &&
        prev.left === next.left &&
        prev.top === next.top &&
        prev.bottom === next.bottom &&
        prev.maxHeight === next.maxHeight &&
        prev["--qf-menu-anchor-w"] === next["--qf-menu-anchor-w"]
      ) {
        return prev;
      }
      return next;
    });
  }, []);

  /* Placement en `useLayoutEffect` : le menu est deja monte (donc mesurable)
     et le navigateur n'a pas encore peint, d'ou un premier clic juste, sans
     saut visible. La largeur de l'ancre est posee sur le noeud avant la
     mesure, sinon `.qf-dlg-menu` retombe sur son `100%` de repli — c'est-a-dire
     la largeur du body, le portail etant enfant de `document.body` — et le
     recalage horizontal part faux au premier affichage. */
  useLayoutEffect(() => {
    if (!open) {
      setPos(null);
      return undefined;
    }
    const menu = menuRef.current;
    const el = wrapRef.current;
    if (!menu || !el) return undefined;
    setHi(selectedIndex);
    menu.style.setProperty(
      "--qf-menu-anchor-w",
      `${Math.round(el.getBoundingClientRect().width)}px`
    );
    place();
    const ro =
      typeof ResizeObserver === "function" ? new ResizeObserver(place) : null;
    if (ro) ro.observe(menu);
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    return () => {
      if (ro) ro.disconnect();
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, true);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const reveal = (i) =>
    menuRef.current?.children[i]?.scrollIntoView({ block: "nearest" });

  // A l'ouverture, une fois la hauteur du menu posee : valeur courante visible.
  const placed = pos !== null;
  useLayoutEffect(() => {
    if (placed) reveal(selectedIndex);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [placed]);

  const pick = (v) => {
    setOpen(false);
    onChange(v);
  };

  const onKeyDown = (e) => {
    if (e.key === "Escape") {
      if (open) e.stopPropagation();
      setOpen(false);
      return;
    }
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      if (!open) {
        setOpen(true);
        return;
      }
      const step = e.key === "ArrowDown" ? 1 : -1;
      if (!options.length) return;
      const next = (hi + step + options.length) % options.length;
      setHi(next);
      reveal(next);
      return;
    }
    if (open && e.key === "Enter") {
      e.preventDefault();
      const opt = options[hi];
      if (opt) pick(opt.v);
    }
  };

  return (
    <span className={`${pillClass} qf-select`} title={title} ref={wrapRef}>
      <button
        type="button"
        id={id}
        className="qf-select-btn"
        onClick={() => setOpen((v) => !v)}
        onKeyDown={onKeyDown}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={ariaLabel}
        data-testid={testid}
      >
        <span className="qf-select-value">{current ? current.label : ""}</span>
        <ChevronDown className="qf-select-chevron" aria-hidden="true" />
      </button>
      {children}
      {open &&
        createPortal(
          <>
          <div
            className="fixed inset-0 z-[69]"
            role="button"
            tabIndex={-1}
            aria-label="Fermer le menu"
            onClick={() => setOpen(false)}
            onKeyDown={(e) => {
              if (e.key === "Escape" || e.key === "Enter") setOpen(false);
            }}
            data-testid={`${testid}-backdrop`}
          />
          <div
            className={`qf-menu qf-menu--select qf-menu--fixed ${menuClass}`}
            ref={menuRef}
            style={pos || { position: "fixed", visibility: "hidden" }}
            role="listbox"
            aria-label={ariaLabel}
            data-testid={`${testid}-menu`}
          >
            {options.map((o, i) => (
              <button
                key={o.v}
                type="button"
                role="option"
                aria-selected={o.v === value}
                // mousemove et non mouseenter : le defilement au clavier sous un
                // pointeur immobile ne doit pas voler la surbrillance.
                onMouseMove={() => setHi(i)}
                onClick={() => pick(o.v)}
                className={`qf-menu-item qf-menu-item--opt${
                  o.v === value ? " is-active" : ""
                }${i === hi ? " is-hi" : ""}`}
                data-testid={`${testid}-option-${o.v || "default"}`}
              >
                {o.v === value ? (
                  <Check className="qf-menu-tick" />
                ) : (
                  <span className="qf-menu-tick" aria-hidden="true" />
                )}
                <span className="qf-select-optlabel">{o.label}</span>
              </button>
            ))}
          </div>
          </>,
          document.body
        )}
    </span>
  );
}

export default QfSelect;
