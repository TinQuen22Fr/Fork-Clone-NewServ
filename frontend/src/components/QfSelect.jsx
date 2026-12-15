/*
 * Quentin Unchained Forge — Copyright (C) 2026 Quentin Dumont
 *
 * Ce programme est un logiciel libre : vous pouvez le redistribuer et/ou le
 * modifier selon les termes de la GNU General Public License telle que publiée
 * par la Free Software Foundation, soit la version 3, soit (à votre choix)
 * toute version ultérieure. Il est distribué SANS AUCUNE GARANTIE.
 * Voir le fichier LICENSE ou <https://www.gnu.org/licenses/>.
 */
import React, { useEffect, useState } from "react";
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
  const current = options.find((o) => o.v === value);
  const selectedIndex = Math.max(
    0,
    options.findIndex((o) => o.v === value)
  );

  useEffect(() => {
    if (open) setHi(selectedIndex);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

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
      setHi((i) => (i + step + options.length) % options.length);
      return;
    }
    if (open && e.key === "Enter") {
      e.preventDefault();
      const opt = options[hi];
      if (opt) pick(opt.v);
    }
  };

  return (
    <span className={`${pillClass} qf-select`} title={title}>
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
      {open && (
        <>
          <div
            className="fixed inset-0 z-30"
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
            className={`qf-menu qf-menu--select ${menuClass}`}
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
                onMouseEnter={() => setHi(i)}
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
        </>
      )}
    </span>
  );
}

export default QfSelect;
