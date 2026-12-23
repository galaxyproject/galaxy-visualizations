import { filled } from "@/filled";

/* Pick the first option not already used on the track for each unset input. */
export function initialValues(inputs, optionsList, track) {
    const values = {};
    inputs.forEach((input, index) => {
        if (!filled(track[input.name])) {
            const used = inputs.map((other) => values[other.name] ?? track[other.name]);
            const option = optionsList[index].find((candidate) => !used.includes(candidate.value));
            if (option) {
                values[input.name] = option.value;
            }
        }
    });
    return values;
}
