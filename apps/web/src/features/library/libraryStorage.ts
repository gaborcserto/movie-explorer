import { createJSONStorage } from 'zustand/middleware';
import type { StateStorage } from 'zustand/middleware';

import { i18n } from '../../i18n';
import { isRecord, LIBRARY_STORAGE_VERSION } from './libraryItems';
import type { LibraryItem } from './libraryItems';

// Failures degrade to in-memory use with a warning; the store renders it.
let writesBlocked = false;
let warning: string | null = null;
let lastItemsSignature = '{}';
let warningListener: ((message: string | null) => void) | undefined;

export function reportWarning(message: string | null) {
  if (warning === message) {
    return;
  }

  warning = message;
  warningListener?.(message);
}

export function currentWarning(): string | null {
  return warning;
}

/** Re-sends the current warning after the store hydrates or subscribes. */
export function republishWarning() {
  warningListener?.(warning);
}

export function listenForWarnings(listener: (message: string | null) => void) {
  warningListener = listener;
}

const safeStateStorage: StateStorage = {
  getItem(name) {
    try {
      const raw = globalThis.localStorage.getItem(name);

      if (raw === null) {
        return null;
      }

      const parsed: unknown = JSON.parse(raw);

      if (!isRecord(parsed) || typeof parsed.version !== 'number') {
        reportWarning(
          i18n.t(
            'ui.saved_personal_library_data_is_invalid_and_was_ignored_changes_may_not_survive_a_reload'
          )
        );

        return null;
      }

      if (![1, 2, LIBRARY_STORAGE_VERSION].includes(parsed.version)) {
        writesBlocked = true;
        reportWarning(
          parsed.version > LIBRARY_STORAGE_VERSION
            ? i18n.t(
                'ui.personal_library_data_was_created_by_a_newer_app_version_it_is_preserved_but_changes_may_not_survive_a_reload'
              )
            : i18n.t(
                'ui.personal_library_data_uses_an_unsupported_version_it_is_preserved_but_changes_may_not_survive_a_reload'
              )
        );
      } else {
        writesBlocked = false;
        // Preserve older payloads before migration, including unrecognized records.
        // A failed backup allows in-memory use without overwriting the original.
        if (
          parsed.version < LIBRARY_STORAGE_VERSION &&
          globalThis.localStorage.getItem(
            `${name}.v${parsed.version}-backup`
          ) === null
        ) {
          try {
            globalThis.localStorage.setItem(
              `${name}.v${parsed.version}-backup`,
              raw
            );
          } catch {
            writesBlocked = true;
            reportWarning(
              i18n.t(
                'ui.personal_library_migration_could_not_be_saved_your_original_data_is_preserved_changes_may_not_survive_a_reload'
              )
            );
          }
        }

        const storedState = isRecord(parsed.state) ? parsed.state : undefined;
        lastItemsSignature =
          parsed.version < LIBRARY_STORAGE_VERSION
            ? ''
            : JSON.stringify(storedState?.items ?? {});
        if (!writesBlocked) {
          reportWarning(null);
        }
      }

      return raw;
    } catch {
      reportWarning(
        i18n.t(
          'ui.personal_library_data_could_not_be_read_from_this_browser_changes_may_not_survive_a_reload'
        )
      );

      return null;
    }
  },
  setItem(name, value) {
    if (writesBlocked) {
      return;
    }

    try {
      const parsed: unknown = JSON.parse(value);
      const storedState =
        isRecord(parsed) && isRecord(parsed.state) ? parsed.state : undefined;
      const itemsSignature = JSON.stringify(storedState?.items ?? {});

      if (itemsSignature === lastItemsSignature) {
        return;
      }

      globalThis.localStorage.setItem(name, value);
      lastItemsSignature = itemsSignature;
      reportWarning(null);
    } catch {
      reportWarning(
        i18n.t('ui.personal_library_changes_may_not_survive_a_reload')
      );
    }
  },
  removeItem(name) {
    if (writesBlocked) {
      return;
    }

    try {
      globalThis.localStorage.removeItem(name);
    } catch {
      reportWarning(
        i18n.t('ui.personal_library_changes_may_not_survive_a_reload')
      );
    }
  },
};

export const libraryStorage = createJSONStorage<{
  items: Record<string, LibraryItem>;
}>(() => safeStateStorage);
