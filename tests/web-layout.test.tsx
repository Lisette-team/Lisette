import { fireEvent, render, screen } from "@testing-library/react-native";
import { StyleSheet, Text } from "react-native";

import { ActionMenu } from "@/features/manuscripts/action-menu";
import { DataTable } from "@/ui/data-table";
import { InAuthContext, Screen } from "@/ui/screen";
import { SplitView } from "@/ui/split-view";

let mockWide = false;
jest.mock("@/ui/layout", () => ({ useWide: () => mockWide, wideBreakpoint: 960 }));
beforeEach(() => {
  mockWide = false;
});

const column = () => StyleSheet.flatten(screen.getByTestId("screen-column").props.style);

test("a phone keeps the 480 column", async () => {
  await render(<Screen width="page"><Text>x</Text></Screen>);
  expect(column().maxWidth).toBe(480);
});

test("a wide screen reads in a centred column and works on a left-aligned page", async () => {
  mockWide = true;
  const view = await render(<Screen><Text>x</Text></Screen>);
  expect(column().maxWidth).toBe(680);
  await view.rerender(<Screen width="page"><Text>x</Text></Screen>);
  expect(column().maxWidth).toBe(1400);
  expect(column().alignSelf).toBe("flex-start");
});

test("the split view shows the empty detail until something is chosen", async () => {
  const props = { title: "Calls", list: <Text>list</Text>, emptyDetail: "Choose one." };
  const view = await render(<SplitView {...props} detail={null} />);
  expect(screen.getByText("list")).toBeOnTheScreen();
  expect(screen.getByText("Choose one.")).toBeOnTheScreen();
  await view.rerender(<SplitView {...props} detail={<Text>detail</Text>} />);
  expect(screen.getByText("detail")).toBeOnTheScreen();
  expect(screen.queryByText("Choose one.")).toBeNull();
});

test("a table opens a row, and its checkbox selects without opening", async () => {
  const onOpen = jest.fn();
  const onToggle = jest.fn();
  const row = { id: "a", author: "Ana" };
  await render(
    <DataTable
      columns={[{ key: "author", title: "Author", flex: 1, render: (r: typeof row) => r.author }]}
      rows={[row]}
      onOpen={onOpen}
      rowLabel={(r) => `Open ${r.author}`}
      selected={[]}
      onToggle={onToggle}
      selectLabel={(r) => `Select ${r.author}`}
    />,
  );
  expect(screen.getByText("Author")).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole("checkbox", { name: "Select Ana" }));
  expect(onToggle).toHaveBeenCalledWith("a");
  expect(onOpen).not.toHaveBeenCalled();
  await fireEvent.press(screen.getByRole("button", { name: "Open Ana" }));
  expect(onOpen).toHaveBeenCalledWith(row);
});

test("a wide form sits at the left, wide enough for two fields side by side", async () => {
  mockWide = true;
  await render(<Screen width="form"><Text>x</Text></Screen>);
  expect(column().maxWidth).toBe(920);
  expect(column().alignSelf).toBe("flex-start");
});

test("signing in on a wide screen is a small centred form, with no phone title bar", async () => {
  mockWide = true;
  await render(
    <InAuthContext.Provider value>
      <Screen title="Sign in"><Text>x</Text></Screen>
    </InAuthContext.Provider>,
  );
  expect(screen.queryByTestId("screen-header")).toBeNull();
  expect(screen.getByRole("header", { name: "Sign in" })).toBeOnTheScreen();
  expect(column().maxWidth).toBe(400);
});

test("a wide row menu drops down from its button instead of covering the page", async () => {
  mockWide = true;
  await render(<ActionMenu items={[{ label: "Rename", onPress: jest.fn() }]} />);
  await fireEvent.press(screen.getByRole("button"));
  const menu = StyleSheet.flatten(screen.getByTestId("action-menu").props.style);
  expect(menu.position).toBe("absolute");
  expect(menu.right).toBeDefined();
  expect(StyleSheet.flatten(screen.getByTestId("action-menu-overlay").props.style).backgroundColor).toBeUndefined();
});
