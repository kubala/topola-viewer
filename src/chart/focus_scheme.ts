import type {FamilyGraph, StyleScheme} from 'topola/core';

/** The people and families shown in the hourglass chart of a person. */
export interface RelatedSets {
  people: Set<string>;
  families: Set<string>;
}

/**
 * Returns the people and families that an hourglass chart started from the
 * person shows: the person, their ancestors and descendants, and the partners
 * in the families on the way. Siblings, aunts, cousins and other marriages of
 * the ancestors are not included.
 */
export function getRelatedSets(
  graph: FamilyGraph,
  personId: string,
): RelatedSets {
  const people = new Set<string>();
  const families = new Set<string>();

  const addPartners = (familyId: string) => {
    for (const partner of graph.getFamilyPartners(familyId)) {
      if (partner) {
        people.add(partner);
      }
    }
  };

  const walkUp = (id: string) => {
    const familyId = graph.getPersonParentFamily(id);
    if (!familyId || families.has(familyId)) {
      return;
    }
    families.add(familyId);
    addPartners(familyId);
    for (const partner of graph.getFamilyPartners(familyId)) {
      if (partner) {
        walkUp(partner);
      }
    }
  };

  const visitedDown = new Set<string>();
  const walkDown = (id: string) => {
    if (visitedDown.has(id)) {
      return;
    }
    visitedDown.add(id);
    people.add(id);
    for (const familyId of graph.getPersonSpouseFamilies(id)) {
      families.add(familyId);
      addPartners(familyId);
      graph.getFamilyChildren(familyId).forEach(walkDown);
    }
  };

  if (!graph.hasPerson(personId)) {
    return {people, families};
  }
  people.add(personId);
  walkUp(personId);
  walkDown(personId);
  return {people, families};
}

export const DIM_CLASS = 'focus-dim';
export const SELECTED_CLASS = 'focus-selected';

/**
 * A scheme that marks the selected person and, optionally, dims everything
 * that is not shown in the hourglass chart of that person. The selection is
 * read on every update, so changing it needs `Chart.update`, not a new layout.
 */
export function createFocusScheme(options: {
  graph: FamilyGraph;
  getSelectedId: () => string | undefined;
  dim: boolean;
}): StyleScheme {
  let cachedId: string | undefined;
  let cachedSets: RelatedSets | undefined;
  const sets = (): RelatedSets | undefined => {
    const id = options.getSelectedId();
    if (id === undefined) {
      return undefined;
    }
    if (id !== cachedId || !cachedSets) {
      cachedId = id;
      cachedSets = getRelatedSets(options.graph, id);
    }
    return cachedSets;
  };

  return {
    id: 'focus',
    classifyPerson({personId}) {
      if (personId === options.getSelectedId()) {
        return SELECTED_CLASS;
      }
      const related = sets();
      return options.dim && related && !related.people.has(personId)
        ? DIM_CLASS
        : undefined;
    },
    classifyFamily({familyId}) {
      const related = sets();
      return options.dim && related && !related.families.has(familyId)
        ? DIM_CLASS
        : undefined;
    },
    classifyLink({link}) {
      const related = sets();
      return options.dim &&
        related &&
        link.childIndiId !== undefined &&
        !related.people.has(link.childIndiId)
        ? DIM_CLASS
        : undefined;
    },
    getCss(scope) {
      return [
        `${scope} .${DIM_CLASS} { opacity: 0.25; }`,
        `${scope} .${SELECTED_CLASS} { filter: drop-shadow(0 0 2px #1c7ed6) drop-shadow(0 0 5px #1c7ed6) drop-shadow(0 0 10px #1c7ed6); }`,
      ].join('\n');
    },
  };
}
