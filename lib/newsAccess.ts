const managers = new Map([
  ["acc_otomo", "otomo.palco.me@gmail.com"],
  ["acc_sugita", "k.sugita@365keyaki.onmicrosoft.com"],
  ["acc_s_oka", "y.oka@365keyaki.onmicrosoft.com"],
  ["acc_s_tani", "t.tani@365keyaki.onmicrosoft.com"],
]);

type AccountIdentity = { id?: string; email?: string };

export function canManageNews(session: AccountIdentity | null | undefined): boolean {
  const email = session?.email?.trim().toLowerCase();
  return Boolean(session?.id && email && managers.get(session.id) === email);
}

export function isReservedNewsIdentity(account: AccountIdentity): boolean {
  const email = account.email?.trim().toLowerCase();
  return Boolean((account.id && managers.has(account.id)) || (email && [...managers.values()].includes(email)));
}
