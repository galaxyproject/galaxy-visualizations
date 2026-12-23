import { readFileSync } from "node:fs";
import { ActionTypes, addDataToMap, registerEntry, wrapTo } from "@kepler.gl/actions";
import { processGeojson } from "@kepler.gl/processors";
import storeFactory from "./store";

async function fittedMapState(size) {
    let fitted;
    const done = new Promise((resolve) => {
        fitted = () => (next) => (action) => {
            const result = next(action);
            if (action.type === ActionTypes.FIT_BOUNDS) {
                resolve();
            }
            return result;
        };
    });
    const store = storeFactory([fitted], size);
    store.dispatch(registerEntry({ id: "map" }));
    const geojson = JSON.parse(readFileSync("test-data/test.geojson", "utf8"));
    const dataset = { info: { label: "GeoJSON Data", id: "geojson" }, data: processGeojson(geojson) };
    store.dispatch(wrapTo("map", addDataToMap({ datasets: [dataset], options: { centerMap: true } })));
    await done;
    return store.getState().keplerGl.map.mapState;
}

describe("store", () => {
    it("fits the data to the given map size", async () => {
        const narrow = await fittedMapState({ width: 679, height: 828 });
        const wide = await fittedMapState({ width: 1600, height: 828 });
        expect([narrow.width, narrow.height]).toEqual([679, 828]);
        expect([wide.width, wide.height]).toEqual([1600, 828]);
        expect(wide.zoom).toBeGreaterThan(narrow.zoom);
        expect(narrow.longitude).toBeCloseTo(wide.longitude);
    });
});
