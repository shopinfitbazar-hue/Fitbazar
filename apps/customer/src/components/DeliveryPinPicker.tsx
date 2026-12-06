export type PinUpdate = {
  latitude: number;
  longitude: number;
  line1?: string;
  district?: string;
  zone?: string;
  pincode?: string;
};

export type DeliveryPinPickerProps = {
  latitude?: number | null;
  longitude?: number | null;
  disabled?: boolean;
  onConfirm: (pin: PinUpdate) => void;
};

// The Expo web target keeps its manual address entry; the website has a separate map.
export function DeliveryPinPicker(_props: DeliveryPinPickerProps) {
  return null;
}
