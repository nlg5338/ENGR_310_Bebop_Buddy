"use client";

import { NOTE_VALUES, type NoteValueId, type RhythmRules } from "@/lib/rhythm";

// Toggle buttons for which note values the AI may use. At least one must stay on.
// The level picker sets them from a template; users can then change any of them.
export function NoteValueToggles({ rules, onChange, levelName, isLevelTemplate, onUseLevelTemplate }: {
  rules: RhythmRules;
  onChange: (rules: RhythmRules) => void;
  levelName: string;
  isLevelTemplate: boolean;
  onUseLevelTemplate: () => void;
}) {
  function toggle(id: NoteValueId) {
    const on = rules.values.includes(id);
    if (on && rules.values.length === 1) return; // keep at least one
    const values = on ? rules.values.filter((v) => v !== id) : [...rules.values, id];
    onChange({ ...rules, values });
  }

  return (
    <div className="note-values">
      <span className="note-values-title">Note values</span>
      <div className="presets">
        {(Object.keys(NOTE_VALUES) as NoteValueId[]).map((id) => {
          const value = NOTE_VALUES[id];
          const on = rules.values.includes(id);
          return (
            <button
              key={id}
              type="button"
              className={`chip value-chip${on && value.fitsInBar ? " chip-on" : ""}`}
              aria-pressed={on && value.fitsInBar}
              disabled={!value.fitsInBar}
              title={value.fitsInBar ? undefined : "A dotted whole note lasts 6 beats, so it can't fit in a 4/4 bar."}
              onClick={() => toggle(id)}
            >
              <span className="value-symbol" aria-hidden="true">{value.symbol}</span>
              {value.label}
            </button>
          );
        })}
        <button
          type="button"
          className={`chip value-chip${rules.triplets ? " chip-on" : ""}`}
          aria-pressed={rules.triplets}
          onClick={() => onChange({ ...rules, triplets: !rules.triplets })}
        >
          <span className="value-symbol" aria-hidden="true">³</span>
          Triplets
        </button>
      </div>
      <p className="hint">
        {isLevelTemplate ? (
          `Set for ${levelName}. Click any value to customize.`
        ) : (
          <>
            Customized.{" "}
            <button type="button" className="link-button" onClick={onUseLevelTemplate}>
              Use the {levelName} set
            </button>
            .
          </>
        )}{" "}
        Buddy only uses the values that are on; rests can be any length.
      </p>
    </div>
  );
}
