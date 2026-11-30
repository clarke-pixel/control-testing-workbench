import { switchUser } from "@/app/actions/user";
import { db } from "@/lib/db";
import { labels } from "@/lib/domain/enums";
import { getCurrentUser } from "@/lib/users";
import { UserSelect } from "./UserSelect";

/** Development user switcher. Every action is attributed to the selected user. */
export async function UserSwitcher() {
  const [users, current] = await Promise.all([db.user.findMany({ orderBy: { role: "desc" } }), getCurrentUser()]);
  return (
    <form action={switchUser} className="flex items-center gap-2 text-sm">
      <label htmlFor="userId" className="text-slate-300">
        Acting as
      </label>
      <UserSelect
        defaultValue={current?.id}
        options={users.map((u) => ({ value: u.id, label: `${u.name} (${labels.role[u.role as "TESTER" | "REVIEWER"]})` }))}
      />
    </form>
  );
}
