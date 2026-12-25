/** The first letters of a name on a small tile. Decoration: the name itself always stands beside it. */
import { Icon } from "./Icon";

const initials = (name: string) => name.trim().split(/\s+/).map((w) => w[0]).slice(-2).join("").toUpperCase();

/** Without a name yet, a person. */
export const Avatar = ({ name = "" }: { name?: string }) => <span className="avatar" aria-hidden="true">{initials(name) || <Icon name="user" size={22} />}</span>;
