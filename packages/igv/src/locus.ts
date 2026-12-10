export function locusValid(locus: string): boolean {
    const chrPattern = /^[\w.-]+$/;
    const locusPattern = /^([\w.-]+):(\d{1,3}(?:,\d{3})*|\d+)(?:-(\d{1,3}(?:,\d{3})*|\d+))?$/;
    if (chrPattern.test(locus)) {
        return true;
    } else {
        const match = locus.match(locusPattern);
        if (match) {
            const start = parseInt(match[2].replace(/,/g, ""), 10);
            const end = match[3] ? parseInt(match[3].replace(/,/g, ""), 10) : start + 1;
            return Number.isInteger(start) && Number.isInteger(end) && start < end;
        } else {
            return false;
        }
    }
}
