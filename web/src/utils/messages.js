import {ref} from 'vue';
import {getToken} from './token';
import {inboxApi} from '../api';
export const unread=ref(0);
let version=0;
export async function syncUnread(){
  const current=++version, token=getToken();
  if(!token){ unread.value=0; return; }
  try{
    const result=await inboxApi.list({count:1});
    if(current===version && token===getToken()) unread.value=result.unread;
  } catch { if(current===version) unread.value=0; }
}
