import { render } from "@testing-library/react-native";

import { GazeCamera } from "@/features/gaze/gaze-camera";

// The reader's camera with the device pieces replaced: a model that failed to load must be reported, not
// left to look like a camera that sees nobody.
let mockFrames: { frameOutput: object; ready: boolean; error: string | null };
jest.mock("react-native-vision-camera", () => ({ Camera: () => null, useCamera: () => undefined }), { virtual: true });
jest.mock("@/features/gaze/use-gaze-frames", () => ({ useGazeFrames: () => mockFrames }));

describe("GazeCamera", ()  => {
  test("reports a model that failed to load", async () => {
    mockFrames = { frameOutput: {}, ready: false, error: "model failed" };
    const onError = jest.fn();
    await render(<GazeCamera onSample={jest.fn()} onError={onError} />);
    expect(onError).toHaveBeenCalledWith("model failed");
  });

  test("says nothing while the models load or work", async () => {
    mockFrames = { frameOutput: {}, ready: true, error: null };
    const onError = jest.fn();
    await render(<GazeCamera onSample={jest.fn()} onError={onError} />);
    expect(onError).not.toHaveBeenCalled();
  });
});
