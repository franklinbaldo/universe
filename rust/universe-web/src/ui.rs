//! Provisional lab interface. No scientific laws are defined in the UI.
use crate::BrowserMachine;
use std::{cell::RefCell, rc::Rc};
use wasm_bindgen::{prelude::*, JsCast};
use web_sys::{Document, Event, HtmlSelectElement};

struct State { machine: BrowserMachine, context: u8, prediction: Option<f64> }
fn element(doc: &Document, id: &str) -> Result<web_sys::Element, JsValue> {
    doc.get_element_by_id(id).ok_or_else(|| JsValue::from_str(id))
}
fn render(doc: &Document, state: &State) -> Result<(), JsValue> {
    let m = &state.machine;
    element(doc, "state")?.set_text_content(Some(&format!(
        "PROVISIONAL / NOT CANONICAL\nPrediction: {:?}\nHead: {} | twist: {}\nQuality: {:.6}\nKL: {:.8} bits\nEnergy: {:.6} SEU\nResidual: {:.3e}\nTape: {:?}",
        state.prediction, m.head(), m.twist(), m.quality(), m.kl_bits(), m.energy(), m.energy_residual(), m.tape()
    )));
    Ok(())
}
#[wasm_bindgen]
pub fn mount_lab() -> Result<(), JsValue> {
    let doc = web_sys::window().ok_or_else(|| JsValue::from_str("window"))?
        .document().ok_or_else(|| JsValue::from_str("document"))?;
    let state = Rc::new(RefCell::new(State {
        machine: BrowserMachine::new(0).map_err(JsValue::from)?,
        context: 0, prediction: None,
    }));
    render(&doc, &state.borrow())?;
    for (id, bit) in [("zero", Some(false)), ("one", Some(true)), ("reset", None)] {
        let target = element(&doc, id)?;
        let d = doc.clone();
        let s = state.clone();
        let callback = Closure::<dyn FnMut(Event)>::new(move |_| {
            let result = (|| -> Result<(), JsValue> {
                let mut s = s.borrow_mut();
                if let Some(bit) = bit {
                    let context = s.context;
                    let prediction = s.machine.step(bit, context).map_err(JsValue::from)?;
                    s.prediction = Some(prediction);
                    s.context = ((context << 1) | u8::from(bit)) & 7;
                } else {
                    let select: HtmlSelectElement = element(&d, "topology")?.dyn_into()?;
                    let topology = select.value().parse::<u8>().map_err(|_| JsValue::from_str("Invalid topology"))?;
                    s.machine = BrowserMachine::new(topology).map_err(JsValue::from)?;
                    s.context = 0;
                    s.prediction = None;
                }
                render(&d, &s)
            })();
            if let Err(e) = result {
                if let Ok(status) = element(&d, "error") {
                    status.set_text_content(Some(&format!("{e:?}")));
                }
            } else if let Ok(status) = element(&d, "error") {
                status.set_text_content(None);
            }
        });
        target.add_event_listener_with_callback("click", callback.as_ref().unchecked_ref())?;
        callback.forget(); // one listener per control for the lifetime of the page
        target.remove_attribute("disabled")?;
    }
    Ok(())
}
