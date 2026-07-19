import { BOARDS, STARTING_CASH_OPTIONS, type GameSettings } from "@monopoly/shared";

interface Props {
  settings: GameSettings;
  disabled?: boolean;
  showMaxPlayers?: boolean;
  onChange(partial: Partial<GameSettings>): void;
}

const TOGGLES: { key: keyof GameSettings; label: string; hint: string }[] = [
  { key: "doubleRentOnFullSet", label: "x2 rent on full-set properties", hint: "Owning a full set doubles base rent" },
  { key: "vacationCash", label: "Vacation cash", hint: "Taxes and bank payments pool on Vacation" },
  { key: "auctionOnSkip", label: "Auction", hint: "Skipped properties go to the highest bidder" },
  { key: "noRentInPrison", label: "Don't collect rent while in prison", hint: "Imprisoned owners collect no rent" },
  { key: "mortgageEnabled", label: "Mortgage", hint: "Mortgage properties for 50% of their cost" },
  { key: "evenBuild", label: "Even build", hint: "Build and sell evenly within a set" },
  { key: "randomizeOrder", label: "Randomize player order", hint: "Shuffle turn order at game start" },
];

/** shared between local-game setup and the multiplayer lobby (host only) */
export default function SettingsForm({ settings, disabled, showMaxPlayers, onChange }: Props) {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
      <label style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
        <span>Board map</span>
        <select
          disabled={disabled}
          value={settings.boardId}
          onChange={(e) => onChange({ boardId: e.target.value })}
        >
          {Object.values(BOARDS).map((b) => (
            <option key={b.id} value={b.id}>{b.name} ({b.tiles.length} tiles)</option>
          ))}
        </select>
      </label>

      {showMaxPlayers && (
        <label style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
          <span>Max players</span>
          <select
            disabled={disabled}
            value={settings.maxPlayers}
            onChange={(e) => onChange({ maxPlayers: Number(e.target.value) })}
          >
            {[2, 3, 4, 5, 6, 7, 8].map((n) => <option key={n} value={n}>{n}</option>)}
          </select>
        </label>
      )}

      <label style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
        <span>Starting cash</span>
        <select
          disabled={disabled}
          value={settings.startingCash}
          onChange={(e) => onChange({ startingCash: Number(e.target.value) })}
        >
          {STARTING_CASH_OPTIONS.map((c) => <option key={c} value={c}>${c}</option>)}
        </select>
      </label>

      {TOGGLES.map(({ key, label, hint }) => (
        <label key={key} title={hint} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, fontSize: 14 }}>
          <span>{label}</span>
          <input
            type="checkbox"
            disabled={disabled}
            checked={Boolean(settings[key])}
            onChange={(e) => onChange({ [key]: e.target.checked } as Partial<GameSettings>)}
            style={{ width: 18, height: 18 }}
          />
        </label>
      ))}
    </div>
  );
}
