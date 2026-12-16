import { expect, test } from 'bun:test';
import { recoveryRates } from '../supabase/functions/_shared/courier-recovery';

const order = {id:'order',tenant_id:'tenant',outlet_id:'branch',latitude:-7.44,longitude:112.72};
function client(latitude: number | null = -7.442) {
  return {from(table: string) {
    const data = table === 'branches' ? {latitude,longitude:112.728} : [{quantity:1,price:12000,products:{name:'Kopi'}}];
    const query: any = {select(){return query;},eq(){return query;},maybeSingle:async()=>({data,error:null}),then:(resolve:any)=>Promise.resolve({data,error:null}).then(resolve)};
    return query;
  }};
}
test('recovery only quotes actual available Grab/GoSend instant rates, never books', async () => {
  let endpoint='';
  const rates=await recoveryRates(client(),order,'test',async(url)=>{
    endpoint=String(url);
    return Response.json({success:true,pricing:[
      {courier_code:'grab',courier_service_code:'instant',courier_name:'Grab',courier_service_name:'Instant',price:10000},
      {courier_code:'gojek',courier_service_code:'instant',courier_name:'GoSend',courier_service_name:'Instant',price:12000},
      {courier_code:'grab',courier_service_code:'same_day',price:8000},
      {courier_code:'jne',courier_service_code:'instant',price:5000},
    ]});
  });
  expect(endpoint).toBe('https://api.biteship.com/v1/rates/couriers');
  expect(rates.map(r=>[r.courier_code,r.price])).toEqual([['grab',10000],['gojek',12000]]);
});
test('missing destination or outlet coordinates never contact provider',async()=>{
  let calls=0;
  await expect(recoveryRates(client(null),order,'test',async()=>{calls++;return Response.json({});})).rejects.toThrow('Lokasi');
  expect(calls).toBe(0);
});