// Same site and API as the infinite-sudoku Worker, under a shorter address.
export default { fetch: (request, env) => env.SITE.fetch(request) };
