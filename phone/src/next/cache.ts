/** Stands in for `next/cache`. The screen is redrawn from the database before the action counts as finished. */
import { refresh } from "../router";
export const revalidatePath = () => refresh();
