import { act, fireEvent, render, waitFor } from "@testing-library/react-native";

import { resolveCalibration, waitForCalibration } from "@/features/gaze/calibration-result";
import { CameraSheet } from "@/features/gaze/camera-sheet";
import { gazeSupported } from "@/features/gaze/support";
import en from "@/i18n/en.json";
import "@/i18n";
import ro from "@/i18n/ro.json";

// Task 6: the camera sheet's choices, the registry that returns the calibration to its opener, and the copy.
let screen: Awaited<ReturnType<typeof render>>;
const setup = async (requestCamera: () => Promise<boolean>) => {
  const onChoose = jest.fn();
  screen = await render(<CameraSheet visible busy={false} onChoose={onChoose} requestCamera={requestCamera} />);
  return onChoose;
};
const yes = () => screen.getByRole("button", { name: ro.gaze.agree });

describe("CameraSheet", () => {
  it("keeps Yes disabled until the 16+ box is ticked", async () => {
    const requestCamera = jest.fn().mockResolvedValue(true);
    const onChoose = await setup(requestCamera);
    await fireEvent.press(yes());
    expect(requestCamera).not.toHaveBeenCalled();
    expect(onChoose).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByRole("checkbox", { name: ro.gaze.age }));
    await fireEvent.press(yes());
    await waitFor(() => expect(onChoose).toHaveBeenCalledWith(true));
  });

  it("reports false when the phone refuses the camera", async () => {
    const onChoose = await setup(jest.fn().mockResolvedValue(false));
    await fireEvent.press(screen.getByRole("checkbox", { name: ro.gaze.age }));
    await fireEvent.press(yes());
    await waitFor(() => expect(onChoose).toHaveBeenCalledWith(false));
  });

  it("reports false when asking for the camera throws", async () => {
    const onChoose = await setup(jest.fn().mockRejectedValue(new Error("no")));
    await fireEvent.press(screen.getByRole("checkbox", { name: ro.gaze.age }));
    await fireEvent.press(yes());
    await waitFor(() => expect(onChoose).toHaveBeenCalledWith(false));
  });

  it("reports false for No, thanks without asking the phone", async () => {
    const requestCamera = jest.fn();
    const onChoose = await setup(requestCamera);
    await fireEvent.press(screen.getByRole("button", { name: ro.gaze.decline }));
    expect(onChoose).toHaveBeenCalledWith(false);
    expect(requestCamera).not.toHaveBeenCalled();
  });
});

describe("CameraSheet while the phone asks", () => {
  it("ignores the backdrop and back button until the answer, then reports once", async () => {
    let answer: (granted: boolean) => void = () => {};
    const onChoose = await setup(() => new Promise<boolean>((resolve) => (answer = resolve)));
    await fireEvent.press(screen.getByRole("checkbox", { name: ro.gaze.age }));
    await fireEvent.press(yes());
    // The backdrop comes first among the elements labelled "No, thanks".
    await fireEvent.press(screen.getAllByLabelText(ro.gaze.decline)[0]);
    await act(async () => screen.root!.props.onRequestClose());
    expect(onChoose).not.toHaveBeenCalled();
    answer(true);
    await waitFor(() => expect(onChoose).toHaveBeenCalledTimes(1));
    expect(onChoose).toHaveBeenCalledWith(true);
  });

  it("ignores dismissing while the answer is being saved", async () => {
    const onChoose = jest.fn();
    screen = await render(<CameraSheet visible busy onChoose={onChoose} requestCamera={jest.fn()} />);
    await act(async () => screen.root!.props.onRequestClose());
    await fireEvent.press(screen.getByLabelText(ro.gaze.decline));
    expect(onChoose).not.toHaveBeenCalled();
  });

  it("needs a fresh tick each time the sheet opens", async () => {
    const requestCamera = jest.fn().mockResolvedValue(true);
    const onChoose = jest.fn();
    const sheet = (visible: boolean) => <CameraSheet visible={visible} busy={false} onChoose={onChoose} requestCamera={requestCamera} />;
    screen = await render(sheet(true));
    await fireEvent.press(screen.getByRole("checkbox", { name: ro.gaze.age }));
    await screen.rerender(sheet(false));
    await screen.rerender(sheet(true));
    await fireEvent.press(yes());
    expect(requestCamera).not.toHaveBeenCalled();
  });
});

describe("calibration result registry", () => {
  it("hands the result to the opener once", async () => {
    const { id, result } = waitForCalibration();
    resolveCalibration(id, true);
    resolveCalibration(id, false);
    await expect(result).resolves.toBe(true);
  });

  it("keeps openers apart and ignores unknown ids", async () => {
    const a = waitForCalibration();
    const b = waitForCalibration();
    expect(a.id).not.toBe(b.id);
    resolveCalibration("nope", true);
    resolveCalibration(b.id, null);
    await expect(b.result).resolves.toBeNull();
    resolveCalibration(a.id, false);
    await expect(a.result).resolves.toBe(false);
  });
});

describe("gaze copy and support", () => {
  it("has the Romanian strings, with diacritics", () => {
    expect(ro.gaze.title).toBe("Citește cu camera frontală");
    expect(ro.gaze.promise).toBe("Imaginile nu pleacă niciodată de pe telefon și nu păstrăm nimic despre fața ta.");
    expect(ro.gaze.age).toBe("Am cel puțin 16 ani");
    expect(ro.gaze.agree).toBe("Da, folosesc camera");
    expect(ro.gaze.decline).toBe("Nu, mulțumesc");
    expect(ro.gaze.calibrationIntro).toBe("Urmărește punctul cu privirea, fără să miști capul.");
    expect(ro.gaze.turn).toBe("Întoarce tableta");
  });

  it("has the same keys in English", () => {
    expect(Object.keys(en.gaze).sort()).toEqual(Object.keys(ro.gaze).sort());
  });

  it("is off where the camera module does not load", () => {
    expect(gazeSupported).toBe(false);
  });
});
