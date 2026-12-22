import { joinPointer, parsePointer } from '../pointer.ts';

/**
 * Maps the JSON Pointers of the view model to those of the OECM model it was read from, so that
 * what the checks of the view model find is reported where the model says it. Each object of the
 * view model is mapped to the object it comes from, with the members it renames; a pointer below
 * them keeps its remaining segments.
 */
export class PointerMap {
  readonly #map = new Map<string, string>();

  /**
   * Maps an object, and the members it names differently: a view member, or a pointer from the
   * view object when it starts with '/', to a model member, a pointer from the model object when
   * it starts with '/', or the model object itself when empty.
   */
  object(view: string, model: string, renames: Readonly<Record<string, string>> = {}): void {
    this.#map.set(view, model);
    for (const [from, to] of Object.entries(renames))
      this.#map.set(
        from.startsWith('/') ? view + from : joinPointer(view, from),
        to === '' || to.startsWith('/') ? model + to : joinPointer(model, to),
      );
  }

  /** Maps one pointer of the view model to the model. */
  set(view: string, model: string): void {
    this.#map.set(view, model);
  }

  /** The pointer of the model that a pointer of the view model stands for. */
  toModel(view: string): string {
    const segments = parsePointer(view);
    if (segments === undefined) return view;
    for (let length = segments.length; length >= 0; length -= 1) {
      const prefix = joinPointer('', ...segments.slice(0, length));
      const found = this.#map.get(prefix);
      if (found !== undefined) return joinPointer(found, ...segments.slice(length));
    }
    return '';
  }
}
