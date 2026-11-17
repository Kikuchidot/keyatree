const ROOT = new URL("../../", import.meta.url).href;

export async function resolve(specifier, context, next) {
  if (specifier.startsWith("@/")) {
    return next(new URL(`./${specifier.slice(2)}.ts`, ROOT).href, context);
  }
  try {
    return await next(specifier, context);
  } catch (error) {
    if (specifier.startsWith(".") && !specifier.match(/\.[a-z]+$/i)) {
      return next(`${specifier}.ts`, context);
    }
    throw error;
  }
}
