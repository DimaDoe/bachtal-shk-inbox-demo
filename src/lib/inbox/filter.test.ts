import { expect, test } from "vitest";
import {
  filterInboxItems,
  leertextFuerFilter,
  parseInboxQuery,
  type InboxListFilterItem,
} from "./filter";

const anfragen: InboxListFilterItem[] = [
  {
    id: "30000000-0000-4000-8000-000000000001",
    category: "notdienst",
    status: "neu",
    origin: "telefon",
  },
  {
    id: "30000000-0000-4000-8000-000000000002",
    category: "heizungstausch",
    status: "neu",
    origin: "formular",
  },
  {
    id: "30000000-0000-4000-8000-000000000003",
    category: "wartung",
    status: "in_arbeit",
    origin: "mail",
  },
  {
    id: "30000000-0000-4000-8000-000000000004",
    category: "bafa",
    status: "erledigt",
    origin: "formular",
  },
  {
    id: "30000000-0000-4000-8000-000000000005",
    category: "reklamation",
    status: "erledigt",
    origin: "telefon",
  },
];

test("Filter nach Kategorie notdienst liefert nur den Notdienst", () => {
  const treffer = filterInboxItems(anfragen, {
    status: null,
    category: "notdienst",
    origin: null,
  });

  expect(treffer.map((zeile) => zeile.id)).toEqual([
    "30000000-0000-4000-8000-000000000001",
  ]);
  expect(treffer.every((zeile) => zeile.category === "notdienst")).toBe(true);
});

test("Filter nach Status erledigt liefert nur erledigte Anfragen", () => {
  const treffer = filterInboxItems(anfragen, {
    status: "erledigt",
    category: null,
    origin: null,
  });

  expect(treffer.map((zeile) => zeile.id)).toEqual([
    "30000000-0000-4000-8000-000000000004",
    "30000000-0000-4000-8000-000000000005",
  ]);
  expect(treffer.every((zeile) => zeile.status === "erledigt")).toBe(true);
});

test("Filterkombination ohne Treffer ergibt eine leere Liste und keinen Fehler", () => {
  const filter = {
    status: "erledigt" as const,
    category: "notdienst" as const,
    origin: null,
  };

  expect(() => filterInboxItems(anfragen, filter)).not.toThrow();
  expect(filterInboxItems(anfragen, filter)).toEqual([]);
  expect(leertextFuerFilter(filter, 0)).toBe(
    "Keine Anfragen für diese Filter.",
  );
});

test("optionale Herkunft grenzt die Liste zusätzlich ein", () => {
  const treffer = filterInboxItems(anfragen, {
    status: "erledigt",
    category: null,
    origin: "telefon",
  });

  expect(treffer.map((zeile) => zeile.id)).toEqual([
    "30000000-0000-4000-8000-000000000005",
  ]);
});

test("unbekannte Filterwerte stürzen nicht ab und werden ignoriert", () => {
  const filter = parseInboxQuery({
    status: "quatsch",
    category: ["notdienst", "wartung"],
    origin: "",
  });

  expect(filter).toEqual({
    status: null,
    category: "notdienst",
    origin: null,
  });
  expect(() => filterInboxItems(anfragen, filter)).not.toThrow();
  expect(filterInboxItems(anfragen, filter)).toHaveLength(1);
});

test("ohne gesetzten Filter bleibt der Leertext der allgemeine Hinweis", () => {
  expect(
    leertextFuerFilter({ status: null, category: null, origin: null }, 0),
  ).toBe("Keine Anfragen vorhanden.");
});
