import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import Entry from "@/app/(app)/entry/[id]";
import i18n from "@/i18n";

const mockSend = jest.fn(async () => ({data:"entry-1",error:null}));
jest.mock("expo-router", () => ({
  useCanGoBack: () => false,
  useLocalSearchParams: () => ({id:"call-1"}),
  useFocusEffect: (fn:()=>void) => require("react").useEffect(fn,[fn]),
  router:{canGoBack:()=>false},
}));
jest.mock("@/features/account/session",()=>({useSession:()=>({userId:"writer"})}));
jest.mock("@/lib/supabase",()=>({supabase:{
  rpc:(...args:[])=>mockSend(...args),
  from:()=>({select:()=>({eq:()=>({single:async()=>({data:{display_name:"Ana",pen_name:"Luna"},error:null})})})}),
}}));
jest.mock("@/features/submissions/api",()=>({getContact:async()=>({contact_email:"writer@example.test",phone:null})}));
jest.mock("@/features/calls/api",()=>({listGenres:async()=>[]}));
jest.mock("@/features/manuscripts/api",()=>({listWorks:async()=>["First","Second"].map(title=>({id:title,title,versions:[{id:title+"-v1"}]}))}));
jest.mock("@/features/submissions/catalogue-api",()=>({getOpenCall:async()=>({
  id:"call-1",title:"Autumn",sharing_policy:"author_controlled",genre_ids:[],
  announcement:{author:["penName","email"],conditions:{},works:[{creation:"Poetry",maximum:"2"}]},
})}));
test("the writer sends two selected works together after seeing the requested account details", async()=>{
  await i18n.changeLanguage("en");
  await render(<Entry/>);
  expect(await screen.findByText("Pen name · Luna")).toBeOnTheScreen();
  expect(screen.queryByText(/Ana/)).toBeNull();
  await fireEvent.press(screen.getByRole("checkbox",{name:"First"}));
  await fireEvent.press(screen.getByRole("checkbox",{name:"Second"}));
  await fireEvent.press(screen.getByRole("checkbox",{name:/I confirm that I wrote/}));
  await fireEvent.press(screen.getByRole("button",{name:"Send entry"}));
  await waitFor(()=>expect(mockSend).toHaveBeenCalledWith("send_literary_entry",expect.objectContaining({
    call_id:"call-1",accepted:true,works:[{version:"First-v1",creation:"Poetry"},{version:"Second-v1",creation:"Poetry"}],
  })));
  expect(await screen.findByText("Your entry has been sent.")).toBeOnTheScreen();
});
