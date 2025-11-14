import "./style.css";
import { findScales, getWeightFromScale } from "./scale.ts";

document.querySelector<HTMLDivElement>("#app")!.innerHTML = `
  <div>
    <div class="card">
      <button id="scale-reader" type="button">Read Scale</button>
      <span id="scale-reading">Click to read weight from the first connected scale</span>
    </div>
  </div>
`;

const scaleReaderButton =
  document.querySelector<HTMLButtonElement>("#scale-reader")!;
const scaleReadingSpan =
  document.querySelector<HTMLSpanElement>("#scale-reading")!;
scaleReaderButton.addEventListener("click", async () => {
  const devices = await findScales();
  if (devices.length === 0) {
    console.log("No scales found");
    return;
  }
  const first = devices[0];
  const reading = await getWeightFromScale(first);
  console.log("Got reading from scale:", reading);
  scaleReadingSpan.innerText = `Weight: ${reading.weight} ${reading.unit}`;
});
