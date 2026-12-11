import { render } from "@testing-library/react-native";

import { Screen } from "@/ui/screen";

import { SafeArea } from "./helpers/safe-area";

const mockCanGoBack = jest.fn();
// The history says so through a hook, which redraws the page when it learns of it; the router object is not read.
jest.mock("expo-router", () => ({ router: { back: jest.fn() }, useCanGoBack: () => mockCanGoBack() }));

describe("the back arrow", () => {
  test("follows the navigation history, which knows of a page just opened only after it first renders", async () => {
    mockCanGoBack.mockReturnValue(false);
    const page = () => <SafeArea><Screen title="Intră în cont" backLabel="Înapoi"><></></Screen></SafeArea>;
    const view = await render(page());
    expect(view.queryByRole("button", { name: "Înapoi" })).toBeNull();
    // The history now has the page: the arrow appears with no other change to the screen.
    mockCanGoBack.mockReturnValue(true);
    await view.rerender(page());
    expect(view.getByRole("button", { name: "Înapoi" })).toBeOnTheScreen();
  });

  test("stays hidden when there is really nowhere to go back to", async () => {
    mockCanGoBack.mockReturnValue(false);
    const view = await render(<SafeArea><Screen title="Intră în cont" backLabel="Înapoi"><></></Screen></SafeArea>);
    expect(view.queryByRole("button", { name: "Înapoi" })).toBeNull();
  });
});
