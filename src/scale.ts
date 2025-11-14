interface FindScaleOptions {
  vendorId?: number;
  productId?: number;
}

const SCALE_VENDOR_ID_LIST = [
  0x1446, // Stamps.com
  0x7b7c, // USPS
  0x2474, // Stamps.com
  0x0eb8, // Mettler Toledo
  0x6096, // Dymo
  0x0b67, // Fairbanks
];

async function requestScaleAccess() {
  await navigator.hid.requestDevice({
    filters: SCALE_VENDOR_ID_LIST.map((vendorId) => ({
      vendorId,
    })),
  });
}

function findKnownScales(): Promise<HIDDevice[]> {
  return navigator.hid
    .getDevices()
    .then((devices) =>
      devices.filter((device: HIDDevice) =>
        SCALE_VENDOR_ID_LIST.includes(device.vendorId)
      )
    );
}

async function getScales() {
  let devices = await findKnownScales();
  if (devices.length === 0) {
    // no scales found, request access and try again
    await requestScaleAccess();
  }

  devices = await navigator.hid.getDevices();
  if (devices.length === 0) {
    throw new Error("No HID devices found");
  }

  return devices;
}

const UNITS = [
  "units", // unknown
  "mg", // milligrams
  "g", // grams
  "kg", // kilograms
  "cd", // carats
  "taels", // taels
  "grains", // grains
  "dwt", // pennyweights
  "tonnes", // metric tonnes
  "tons", // US tons
  "ozt", // troy ounces
  "oz", // ounces
  "lbs", // pounds
];

export async function findScales(options?: FindScaleOptions) {
  let scales = await getScales();

  if (options) {
    if (options.vendorId) {
      scales = scales.filter(
        (device: HIDDevice) => device.vendorId === options.vendorId
      );
    }
    if (options.productId) {
      scales = scales.filter(
        (device: HIDDevice) => device.productId === options.productId
      );
    }
  }

  return scales;
}

interface ScaleReading {
  weight: number;
  unit: string;
}

export function determineReading(data: DataView): ScaleReading | null {
  const status = data.getUint8(0);
  let expt = data.getUint8(2);
  const unitCode = data.getUint8(1);
  const unit = UNITS[unitCode] || "unknown";
  let weight = 0;

  switch (status) {
    case 0x01: // error
      console.error("Scale reported an error");
      return null;
    case 0x02: // zeroed
      console.log("Scale is zeroed");
      return null;
    case 0x03: // weighing
      return null;
    case 0x04: // read report
      weight = data.getUint8(3) | (data.getUint8(4) << 8);
      if (expt !== 0 && expt !== 255) {
        if (expt > 127) {
          expt -= 256;
        }
        weight = weight * Math.pow(10, expt);
      }
      return { weight, unit };
  }

  return null;
}

async function getStableReading(device: HIDDevice): Promise<ScaleReading> {
  const buffer: ScaleReading[] = [];
  const bufferLength = 50;
  let lastStatus: null | number = null;
  return new Promise((resolve) => {
    device.oninputreport = (event) => {
      const { data } = event;
      const status = data.getUint8(0);
      if (status !== lastStatus) {
        buffer.length = 0;
        lastStatus = status;
      }

      const reading = determineReading(data);
      if (!reading) {
        return;
      }

      buffer.push(reading);
      // if we have enough readings, process them and return
      if (buffer.length >= bufferLength) {
        // average the weights
        const avgWeight =
          buffer.reduce((sum, reading) => sum + reading.weight, 0) /
          buffer.length;
        resolve({ weight: avgWeight, unit: reading.unit });
      }
    };
  });
}

export async function getWeightFromScale(
  device: HIDDevice
): Promise<ScaleReading> {
  if (!device.opened) {
    await device.open();
  }

  const reading = await getStableReading(device);
  await device.close();
  return reading;
}
