// The fixture injects a signed synthetic token. Reports and HTTP are production code.
export const useAuth = () => ({ user: { roles: ['ASSISTANT'], permissions: [] } });
export const useRouter = () => ({ push: (path: string) => window.location.assign(path + window.location.search) });
export const usePathname = () => window.location.pathname;
