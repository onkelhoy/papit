import type { DragListItem } from "components/item/component";

/** `detail` of the `reorder` event. Indexes count the list's items from 0. */
export type ReorderDetail = {
    /** The item that moves */
    item: DragListItem;
    /** Its index before the move */
    from: number;
    /** Its index after the move */
    to: number;
};
