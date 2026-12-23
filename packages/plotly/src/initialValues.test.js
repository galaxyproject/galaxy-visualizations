import { describe, it, expect } from "vitest";
import { initialValues } from "./initialValues.js";

const numbers = [{ value: "1" }, { value: "2" }, { value: "3" }];
const all = [{ value: "0" }, ...numbers];

describe("initialValues", () => {
    it("picks distinct columns within a track", () => {
        const inputs = [{ name: "x" }, { name: "y" }];
        expect(initialValues(inputs, [numbers, numbers], { group: "auto", x: null, y: null })).toEqual({
            x: "1",
            y: "2",
        });
    });

    it("skips a column already used by another input", () => {
        const inputs = [{ name: "labels" }, { name: "values" }];
        expect(initialValues(inputs, [all, numbers], { labels: null, values: null })).toEqual({
            labels: "0",
            values: "1",
        });
        expect(initialValues(inputs, [numbers, numbers], { labels: null, values: null })).toEqual({
            labels: "1",
            values: "2",
        });
    });

    it("leaves set columns alone", () => {
        const inputs = [{ name: "x" }, { name: "y" }];
        expect(initialValues(inputs, [numbers, numbers], { x: "2", y: null })).toEqual({ y: "1" });
        expect(initialValues(inputs, [numbers, numbers], { x: "2", y: "3" })).toEqual({});
    });

    it("leaves a column unset when no suitable one is left", () => {
        const inputs = [{ name: "x" }, { name: "y" }];
        expect(initialValues(inputs, [[{ value: "1" }], [{ value: "1" }]], { x: null, y: null })).toEqual({ x: "1" });
        expect(initialValues(inputs, [[], []], { x: null, y: null })).toEqual({});
    });
});
