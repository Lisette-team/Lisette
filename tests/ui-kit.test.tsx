import { fireEvent, render } from "@testing-library/react-native";
import { Text } from "react-native";

import { Banner } from "@/ui/banner";
import { Button } from "@/ui/button";
import { FilterPill } from "@/ui/filter-pill";
import { ListRow } from "@/ui/list-row";
import { PageSection } from "@/ui/page-section";
import { Screen } from "@/ui/screen";
import { Segmented } from "@/ui/segmented";
import { Steps } from "@/ui/steps";
import { colors, space } from "@/ui/theme";

import { SafeArea } from "./helpers/safe-area";

describe("ui kit", () => {
  test("a secondary button has its own fill, so it stays visible over a profile backdrop", async () => {
    const view = await render(<Button label="Setări" variant="secondary" onPress={() => {}} />);
    expect(view.getByRole("button", { name: "Setări" })).toHaveStyle({ backgroundColor: colors.paper });
  });

  test("a section's action sits level with its title, not under it", async () => {
    const view = await render(<PageSection title="Shelf" action={<Text>Edit</Text>} />);
    expect(view.getByTestId("section-title-row")).toHaveStyle({ flexDirection: "row", alignItems: "center" });
    expect(view.getByText("Edit")).toBeOnTheScreen();
  });

  test("a compact section opens closer to what is above it", async () => {
    const view = await render(<><PageSection title="A" compact /><PageSection title="B" /></>);
    const [compact, roomy] = view.getAllByTestId("page-section");
    expect(compact).toHaveStyle({ marginTop: space.md });
    expect(roomy).toHaveStyle({ marginTop: space.xxl });
  });

  test("Segmented marks the chosen side and reports a change", async () => {
    const onChange = jest.fn();
    const view = await render(
      <Segmented
        options={[
          { value: "calls", label: "Apeluri deschise" },
          { value: "publications", label: "Publicații" },
        ]}
        value="calls"
        onChange={onChange}
      />,
    );

    expect(view.getByRole("tab", { name: "Apeluri deschise" }).props.accessibilityState.selected).toBe(true);
    await fireEvent.press(view.getByRole("tab", { name: "Publicații" }));
    expect(onChange).toHaveBeenCalledWith("publications");
  });

  test("FilterPill shows its value and drops a menu to pick another", async () => {
    const onChange = jest.fn();
    const view = await render(
      <FilterPill
        label="Gen"
        allLabel="Toate"
        closeLabel="Închide"
        value="novel"
        options={[
          { value: "novel", label: "Roman" },
          { value: "poetry", label: "Poezie" },
        ]}
        onChange={onChange}
      />,
      { wrapper: SafeArea },
    );

    await fireEvent.press(view.getByRole("button", { name: "Gen: Roman" }));
    expect(view.getByRole("radio", { name: "Roman" }).props.accessibilityState.checked).toBe(true);
    await fireEvent.press(view.getByRole("radio", { name: "Poezie" }));
    expect(onChange).toHaveBeenCalledWith("poetry");
    expect(view.queryByRole("radio", { name: "Poezie" })).toBeNull();
  });

  test("FilterPill can clear back to All", async () => {
    const onChange = jest.fn();
    const view = await render(
      <FilterPill label="Gen" allLabel="Toate"
        closeLabel="Închide" value="novel" options={[{ value: "novel", label: "Roman" }]} onChange={onChange} />,
      { wrapper: SafeArea },
    );

    await fireEvent.press(view.getByRole("button", { name: "Gen: Roman" }));
    await fireEvent.press(view.getByRole("radio", { name: "Toate" }));
    expect(onChange).toHaveBeenCalledWith(null);
  });

  test("ListRow is a button with its text when pressable, and plain text otherwise", async () => {
    const onPress = jest.fn();
    const view = await render(
      <>
        <ListRow title="Concurs de debut" subtitle="Editura A · Editură" meta="Până pe 30 nov." onPress={onPress} />
        <ListRow title="Doar text" />
      </>,
    );

    await fireEvent.press(view.getByRole("button", { name: /Concurs de debut/ }));
    expect(onPress).toHaveBeenCalled();
    expect(view.queryByRole("button", { name: /Doar text/ })).toBeNull();
    expect(view.getByText("Până pe 30 nov.")).toBeOnTheScreen();
  });

  test("Banner and Steps render their text", async () => {
    const view = await render(
      <>
        <Banner text="Primește manuscrise acum." />
        <Steps current={2} total={4} label="Pasul 2 din 4" />
      </>,
    );

    expect(view.getByText("Primește manuscrise acum.")).toBeOnTheScreen();
    expect(view.getByText("Pasul 2 din 4")).toBeOnTheScreen();
  });

  test("screen titles stay on one line and shrink to fit", async () => {
    const view = await render(<Screen title="A very long manuscript title"><></></Screen>, { wrapper: SafeArea });
    const title = view.getByRole("header", { name: "A very long manuscript title" });
    expect(title.props.numberOfLines).toBe(1);
    expect(title.props.adjustsFontSizeToFit).toBe(true);
    expect(title.props.minimumFontScale).toBeGreaterThan(0);
  });

  test("a title header stays outside the scrolling content", async () => {
    const view = await render(<Screen title="Titlu"><></></Screen>, { wrapper: SafeArea });

    const header = view.getByTestId("screen-header");
    expect(view.getByRole("header", { name: "Titlu" })).toBeOnTheScreen();
    let node = header.parent;
    while (node && node.type !== "RCTScrollView") node = node.parent;
    expect(node).toBeNull();
  });

  test("a pinned footer stays outside the scrolling content", async () => {
    const view = await render(
      <Screen title="Pasul 2" pinFooter footer={<></>}>
        <></>
      </Screen>,
      { wrapper: SafeArea },
    );

    const footer = view.getByTestId("screen-footer");
    let node = footer.parent;
    while (node && node.type !== "RCTScrollView") node = node.parent;
    expect(node).toBeNull();
  });
});
