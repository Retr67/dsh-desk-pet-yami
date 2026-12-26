import test from 'node:test'
import assert from 'node:assert/strict'
import { apply, name } from '../dsh/index.js'

function pet() {
  const handlers={}, events={}
  apply({
    on(event,fn){events[event]=fn},
    inject(_,fn){fn({webServer:{register({path,handler}){handlers[path]=handler}}})},
  })
  async function get(path, method='GET', headers={}) {
    const result={}
    await handlers[path.includes('sprites')?'/desk-pet/sprites':path](
      {method,url:path,headers:{host:'127.0.0.1:7000','x-dsh-plugin':name,...headers}},
      {writeHead(code,h){Object.assign(result,{code,headers:h})},end(body){result.body=body}})
    return result
  }
  async function status(){
    const response=await get('/desk-pet/status')
    assert.equal(response.code,200)
    const data=JSON.parse(response.body)
    assert.deepEqual(Object.keys(data),['status'])
    return data.status
  }
  return {events,get,status}
}
test('只返回枚举值，同源读取且不缓存，其他方法拒绝',async()=>{
  const a=pet()
  assert.equal((await a.get('/desk-pet/status','POST')).code,405)
  assert.equal((await a.get('/desk-pet/status','GET',{origin:'https://example.invalid'})).code,403)
  assert.equal((await a.get('/desk-pet/status','GET',{'x-dsh-plugin':undefined})).code,403)
  assert.equal((await a.get('/desk-pet/status')).headers['Cache-Control'],'no-store')
  assert.equal(await a.status(),'rest')
})
test('十张原素材只由固定路由提供，支持 HEAD 和缓存',async()=>{
  const a=pet()
  for(const n of ['rest','work','think','wait','error','done','drag','greet','sitting','stand']){
    const r=await a.get('/desk-pet/sprites/'+n+'.png?v=1')
    assert.equal(r.code,200)
    assert.equal(r.headers['Content-Type'],'image/png')
    assert.equal(r.headers['Cross-Origin-Resource-Policy'],'same-origin')
    assert.equal(r.body.subarray(1,4).toString(),'PNG')
  }
  assert.equal((await a.get('/desk-pet/sprites/rest.png','HEAD')).body,undefined)
  assert.equal((await a.get('/desk-pet/sprites/rest.png/other')).code,404)
  assert.equal((await a.get('/desk-pet/sprites/not-found')).code,404)
  assert.equal((await a.get('/desk-pet/sprites/rest.png','POST')).code,405)
})
test('多任务并发完成不提前显示完成，重复状态幂等',async()=>{
  const {events,status}=pet()
  const report=(agent,status)=>events['agent/status']({agent,status})
  const x={}, y={}
  report(x,'running');report(x,'running');report(y,'running');report(x,'idle')
  assert.equal(await status(),'work')
  report(y,'idle')
  assert.equal(await status(),'done')
  events['agent/error']({error:new Error('private text')})
  assert.equal(await status(),'error')
})
test('流结束与取消解除思考状态，按顺序透传数据',async()=>{
  const {events,status}=pet()
  const s=events['llm/stream']({},async function*(){yield 'one';yield 'two'})
  assert.equal((await s.next()).value,'one')
  assert.equal(await status(),'think')
  await s.return()
  assert.equal(await status(),'rest')
  const b=events['llm/stream']({},async function*(){throw Error('interrupted')})
  await assert.rejects(b.next(),/interrupted/)
  assert.equal(await status(),'rest')
})
test('同步异常、并发工具和审批均清理状态，审批优先',async()=>{
  const {events,status}=pet()
  const tool=events['tools/execute'],approval=events['approval/request']
  for(const fn of [tool,approval]){
    await assert.rejects(fn({},()=>{throw Error('failed')}),/failed/)
    assert.equal(await status(),'rest')
  }
  let finish,answer
  const task=tool({},()=>new Promise(r=>{finish=r}))
  assert.equal(await tool({},()=>42),42)
  assert.equal(await status(),'work')
  const wait=approval({},()=>new Promise(r=>{answer=r}))
  assert.equal(await status(),'wait')
  answer('deny')
  assert.equal(await wait,'deny')
  assert.equal(await status(),'work')
  finish('ok')
  assert.equal(await task,'ok')
  assert.equal(await status(),'rest')
})

test('热停用后注销全部接口，重新启用不会重复注册', () => {
  const routes = new Set()
  const scope = {
    webServer: {
      register({ path }) {
        assert.equal(routes.has(path), false)
        routes.add(path)
        return () => routes.delete(path)
      },
    },
    effect: fn => cleanups.push(fn()),
  }
  const cleanups = []
  for (let i = 0; i < 2; i++) {
    apply({ on() {}, inject: (_, fn) => fn(scope) })
    assert.equal(routes.size, 2)
    for (const dispose of cleanups.splice(0)) dispose()
    assert.equal(routes.size, 0)
  }
})
