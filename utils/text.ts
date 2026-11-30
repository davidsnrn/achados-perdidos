
export const normalizeText = (text: string): string => {
    return text
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase();
};

/**
 * Divide a busca em grupos separados por vírgula ou ponto e vírgula.
 * Cada grupo é uma pesquisa independente: grupos são combinados com OR
 * e os termos dentro do grupo com AND.
 * Ex.: "101, 102" -> [["101"], ["102"]]
 *      "mesa 101, cadeira" -> [["mesa", "101"], ["cadeira"]]
 */
export const parseSearchGroups = (search: string): string[][] => {
    return search
        .split(/[,;]/)
        .map(group => normalizeText(group).split(/\s+/).filter(term => term.length > 0))
        .filter(group => group.length > 0);
};

/**
 * Verifica se o texto corresponde à busca, aceitando múltiplos termos
 * separados por vírgula. "101, 102" encontra itens com 101 OU 102.
 */
export const matchesMultiSearch = (text: string, search: string): boolean => {
    const groups = parseSearchGroups(search);
    if (groups.length === 0) return true;

    const normalizedText = normalizeText(text);
    return groups.some(group => group.every(term => normalizedText.includes(term)));
};
