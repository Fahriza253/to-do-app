import type { Locale } from '../../domain/index.ts';
import { formatPluralCount, translate } from '../i18n/formatters.ts';
import type { FeedbackDescriptor } from './feedback.ts';

/**
 * Presentation-layer translator for structured WorkspaceSession feedback descriptors.
 */
export function formatFeedback(
  locale: Locale,
  descriptor: FeedbackDescriptor,
): string {
  switch (descriptor.key) {
    case 'snackbar.groupDeletedListsOnly':
      return translate(locale, descriptor.key, {
        lists: formatPluralCount(
          locale,
          descriptor.affectedListCount,
          'plurals.listOne',
          'plurals.listOther',
        ),
      });
    case 'snackbar.groupDeletedWithChildren':
      return translate(locale, descriptor.key, {
        lists: formatPluralCount(
          locale,
          descriptor.affectedListCount,
          'plurals.listOne',
          'plurals.listOther',
        ),
        tasks: formatPluralCount(
          locale,
          descriptor.affectedTaskCount,
          'plurals.taskOne',
          'plurals.taskOther',
        ),
      });
    case 'snackbar.listDeletedWithTasks':
      return translate(locale, descriptor.key, {
        tasks: formatPluralCount(
          locale,
          descriptor.affectedTaskCount,
          'plurals.taskOne',
          'plurals.taskOther',
        ),
      });
    case 'nav.movedTo': {
      const target =
        descriptor.targetName ?? translate(locale, descriptor.fallbackKey);
      return target.length > 0
        ? translate(locale, 'nav.movedTo', { target })
        : '';
    }
    case 'nav.groupedLists':
      return translate(locale, 'nav.groupedLists', { name: descriptor.name });
    default:
      return translate(locale, descriptor.key);
  }
}
