import { fireEvent, render } from "@testing-library/react-native";

import i18n from "@/i18n";
import { TextField } from "@/ui/text-field";

beforeAll(() => i18n.changeLanguage("en"));

describe("password field", () => {
  test("the letters are hidden until the eye is pressed, and hidden again on a second press", async () => {
    const view = await render(<TextField label="Password" value="secret" onChangeText={() => {}} secureTextEntry />);
    expect(view.getByLabelText("Password")).toHaveProp("secureTextEntry", true);
    await fireEvent.press(view.getByRole("button", { name: "Show password" }));
    expect(view.getByLabelText("Password")).toHaveProp("secureTextEntry", false);
    await fireEvent.press(view.getByRole("button", { name: "Hide password" }));
    expect(view.getByLabelText("Password")).toHaveProp("secureTextEntry", true);
  });

  test("an ordinary field has no eye", async () => {
    const view = await render(<TextField label="Email" value="" onChangeText={() => {}} />);
    expect(view.queryByRole("button")).toBeNull();
  });
});
