import { mkdirSync, writeFileSync } from 'node:fs'
mkdirSync('out/d', { recursive: true })
const D = { dental: 'e7MJLM5VGjY Bg81yWKZlMg LOgBp87WzIk v_2FRXEba94 VckdJzo7ig0 BiknMFl7iOw I-kDEBUMAaQ XJptUS8nbhs aFqSRokmw2E z8BIWPwV3zo Fdku_oMrDvk QA9fRIi6sFw',
skin: 'g-m8EDc4X6Q Pe9IXUuC6QU HtXyytr9304 RJCslxmvBcs qJ1mYraktLg hX9V80PDxrQ 6LIGxWPrAUM UXJES8yvUrc PqyzuzFiQfY MGKzomg0Dts 16mHHrY3PUk HXsYayB33a8 n1fRY4nWg7o 2LxO1Wef8wQ lA0SfyzUo3w',
eye: '7H41oiADqqg Y0D5L-qKUcw aMmDIsdnUro okfR2olVQys yhTtJm0E_hk tRIx_NfMNYA aVvZJC0ynBQ QSqphOrPako XbPhaw-x0i0 OmCH8sh_UcM fiHQ3-D45zo 3r0Mv2Muvyk 3USbpwY7vdc',
oriental: 'QgcdtM9rA5s g2hNOyN18tY Pdea8oxLHkU jwCx_YPY7so kvlMWbViWfc 0MoF-Fe0w0A jmRbgqXLCI0 hrUsSlUvAN4 GXsgFMDZ04g KfNxFzUU2IU',
inside: 'nMyM7fxpokE zbpgmGe27p8 Pk-KuizxQv8 pQ5hSOrkYgE dNFqy2M5-_0 3EIraOmufG4 cTH0dAHdqtQ Pd4lRfKo16U XwguHkKQqSA HuWm7malJ18 zwZpdhoTbU0 RYs4g_FFlAo O1P5tssOjsQ UoemfTGzD7g -4JVGXz1x8g',
rehab: 'pbUWW-CBoqY wGFibXDQlBI vIb5HzilzBs uLWW09LLG04 0d6R1iCh1SE hBLf2nvp-Yc 8qwYA4INVCk LYn0koTX-oo inoZpsBQRqk mvHuY-t4QII 4e017fuMeXE vKbG-Ab-OuY CexT3n-04iw J1trUf0Lj3Q',
obgyn: '87ev1NvhDsU pqfyq0Iur-U WwlLQ9lNv1I PodK1s6yMSE d4BvB5Yu5gg fXSJIpKQ0sI 6SffGzd-tTg gNScIkhJjtg RqcmYrJowIY -25Yf5DvSKs IE8KfewAp-w',
child: 'fx9RJgZYRUE iKCuym5Kt5o kinSYGfBSzc ibZ2QiKkEsg zzUkskBxJMM C5zb9PE9Ccc EiL21cqvo58 VoaS85wEfDQ d5NFf1SLguY oCqGFVUpgm4 TDoPeUSOD1c 3c_yz2YIJbQ YgY1ITp8PMM',
surgery: 'U4FyCp3-KzY LPurJnihmQI vfy71fExF7g KrsoedfRAf4 y5hQCIn1c6o b3y2aiqfbE4 j55TmqkzQ4k d7BwTSp3uQs P9w9U_VyshQ DE6rYp1nAho 0m4ZNiUcFy8 YzyXrKkTDG0 L2R8hKBXFak',
brain: 'QTP8UKW_PgI ibdJjGbrgxI Wl3hAbxMF80 AB0r9z7eRYg tHS9j3HWT1s MhM8LiIzmZw Wz4Mx3JbnzE rUfUd-7WW78 BDKid0yJcAk 8Ls2cnZwAaM m38GHirfWfw 8HkEfVdZdbA Jg89tuvB1iQ X_tBkG0U9yM f2aDTqfnqfE',
doctor: 'hIgeoQjS_iE NFvdKIhxYlU QxkvMblcaJ0 tl447mekwuQ ThpS0DVkPBs E0xu1n9yiPk XjpH81N6rDc DK--4VWK1tw hLxFKjTtv9M 8WYkI3cEZm8 J5UTvRgse7Q iyeUwItlIPk rG5elqddGzo IDM3n0LfNCY 3ewkNkfJj2k NDOYHZ_98Rw JJEOuvnY1Tw MJmsLpeHPfg GBcLdqOBbXE yo01Z-9HQAw zsKFQs2kDpM' }
let ok = 0, bad = 0
for (const [k, v] of Object.entries(D)) for (const id of v.split(' ')) { for (let t = 0; t < 3; t++) { const r = await fetch(`https://unsplash.com/photos/${id}/download?force=true&w=800`, { headers: { 'user-agent': 'Mozilla/5.0' } }).catch(() => null); if (r?.ok && /image/.test(r.headers.get('content-type') ?? '')) { writeFileSync(`out/d/${k}~${id}.jpg`, Buffer.from(await r.arrayBuffer())); ok++; break } if (t === 2) { bad++; console.log(id, r?.status, r?.url?.slice(0, 80)) } await new Promise((s) => setTimeout(s, 1500)) } await new Promise((s) => setTimeout(s, 250)) }
console.log({ ok, bad })
