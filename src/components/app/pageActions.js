// Destino de las acciones primarias: la página llama providePageActions(id) y pone <div id class="contents" /> en #actions del PageHeader.
import { provide } from 'vue';

export const PAGE_ACTIONS_KEY = Symbol('page-actions');

export function providePageActions(id) {
  provide(PAGE_ACTIONS_KEY, `#${id}`);
  return id;
}
