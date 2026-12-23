import { createStore, combineReducers, applyMiddleware, compose } from "redux";
import { INITIAL_UI_STATE, keplerGlReducer, enhanceReduxMiddleware } from "@kepler.gl/reducers";
import { thunk } from "redux-thunk";

function storeFactory(middlewares = [], size = {}) {
    // Use the Kepler reducer sized to the page, with the side panel hidden on start up
    const customizedKeplerReducer = keplerGlReducer.initialState({
        mapState: size,
        uiState: {
            activeSidePanel: null,
            currentModal: null,
            mapControls: {
                ...INITIAL_UI_STATE.mapControls,
                mapLegend: { ...INITIAL_UI_STATE.mapControls.mapLegend, active: true },
            },
        },
    });

    // Build full Redux store
    const reducers = combineReducers({
        keplerGl: customizedKeplerReducer,
    });

    const composeEnhancers = window.__REDUX_DEVTOOLS_EXTENSION_COMPOSE__ || compose;
    return createStore(
        reducers,
        {},
        composeEnhancers(applyMiddleware(...enhanceReduxMiddleware([thunk, ...middlewares]))),
    );
}

export default storeFactory;
