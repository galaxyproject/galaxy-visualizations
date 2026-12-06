import { createStore, combineReducers, applyMiddleware, compose } from "redux";
import { keplerGlReducer, enhanceReduxMiddleware } from "@kepler.gl/reducers";
import thunk from "redux-thunk";

function storeFactory() {
    // Use the Kepler reducer with the side panel hidden on start up
    const customizedKeplerReducer = keplerGlReducer.initialState({
        uiState: {
            activeSidePanel: null,
            currentModal: null,
        },
    });

    // Build full Redux store
    const reducers = combineReducers({
        keplerGl: customizedKeplerReducer,
    });

    const middlewares = enhanceReduxMiddleware([thunk]);
    const composeEnhancers = window.__REDUX_DEVTOOLS_EXTENSION_COMPOSE__ || compose;
    return createStore(reducers, {}, composeEnhancers(applyMiddleware(...middlewares)));
}

export default storeFactory;
