import { Button } from "@/components/ui/button";
import { signOut } from "@/lib/auth/actions";

type UserMenuProps = {
  email: string;
};

export function UserMenu({ email }: UserMenuProps) {
  return (
    <div className="flex flex-wrap items-center justify-end gap-3">
      <span className="max-w-56 truncate text-sm text-slate-600" title={email}>
        {email}
      </span>
      <form action={signOut}>
        <Button size="sm" type="submit" variant="ghost">
          登出
        </Button>
      </form>
    </div>
  );
}
