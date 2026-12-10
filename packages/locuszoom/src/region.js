export const MAX_RANGE = 10000000;

export function regionError(start, end) {
    let error = "";
    if (end - start > MAX_RANGE) {
        error = "We cannot output more than 10Mb at a time!";
    } else if (end <= start) {
        error = "Invalid input: End position must be bigger than start position!";
    }
    return error;
}
