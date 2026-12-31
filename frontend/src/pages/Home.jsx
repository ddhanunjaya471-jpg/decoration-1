import React,{useEffect,useMemo,useRef,useState} from 'react';
import {api,cats,photoPage,IS_STATIC_PAGES} from '../services.js';
import {Header,Contact,Viewer} from '../components/SiteComponents.jsx';
import savedPhotos from '../../seed/photos.json';
const categoryPosition=Object.fromEntries(Object.keys(cats).map((key,index)=>[key,index]));
const PHOTO_PAGE_SIZE=60;
const BASE_URL=import.meta.env.BASE_URL;
const STATIC_GALLERY=import.meta.env.VITE_STATIC_GALLERY==='true'||IS_STATIC_PAGES;
const saved=savedPhotos.map((photo,index)=>({
     id:`saved-${index}-${photo.file}`,
     category:photo.category,
     title:photo.title,
     file:`${BASE_URL}seed/photos/${encodeURIComponent(photo.file)}`,
     small:`${BASE_URL}seed/photos/${encodeURIComponent(photo.thumb)}`,
   }));
function CategoryIcon({category}) {
  const paths = {
    all: <><rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/></>,
    marriage: <><circle cx="12" cy="14.5" r="7"/><path d="M9.5 8 8.5 5l1.5-2h4l1.5 2-1 3"/></>,
    birthday: <path d="M4 21V13h16v8M2.5 21h19M4 16.5q2 1.8 4 0t4 0 4 0 4 0M7 13V9h10v4M9.5 9V6M12 9V6M14.5 9V6M9.5 3.5v.3M12 3.5v.3M14.5 3.5v.3"/>,
    mangala: <path d="M3 13h18c-1 4-4.5 6-9 6s-8-2-9-6ZM8 21.5h8M12 10c-2-1.5-2-3 0-4.5s1.5-2.5 0-3.5c3 1.5 3.5 6 0 8Z"/>,
    engagement: <path d="M12 20S3 14.5 3 8.5C3 5.8 5 4 7.5 4c2 0 3.5 1.2 4.5 2.8C13 5.2 14.5 4 16.5 4 19 4 21 5.8 21 8.5 21 14.5 12 20 12 20Z"/>,
    entrance_gate: <><circle cx="12" cy="12" r="2.5"/>{[0,60,120,180,240,300].map(angle=><ellipse key={angle} cx="12" cy="5.8" rx="2.6" ry="3.6" transform={`rotate(${angle} 12 12)`}/>)}</>,
  };
  return <svg className="i" viewBox="0 0 24 24" aria-hidden="true">{paths[category]}</svg>;
}
function Gallery(){
 const [photos,setPhotos]=useState([]),[category,setCategory]=useState('all'),[error,setError]=useState(''),[viewer,setViewer]=useState(-1),[viewAll,setViewAll]=useState(false);
 const [page,setPage]=useState(1),[hasMore,setHasMore]=useState(false),[loading,setLoading]=useState(true),[loadingMore,setLoadingMore]=useState(false);
 const horizontalList=useRef(null);
 const requestId=useRef(0);
 // Reuse only a complete, recent, live gallery. Paged results still go to the API.
 const completeGallery=useRef(null);
 function recentPhotos(key){
   const snapshot=completeGallery.current;
   if(!snapshot || Date.now()-snapshot.time>=15000)return null;
   return key==='all'?snapshot.photos:snapshot.photos.filter(photo=>photo.category===key);
 }
 useEffect(()=>{
   const row=horizontalList.current;
   if(!row)return;
   function scrollWithWheel(event){
     if(event.ctrlKey || event.shiftKey || Math.abs(event.deltaY)<=Math.abs(event.deltaX))return;
     const remaining=row.scrollWidth-row.clientWidth-row.scrollLeft;
     // Let the page scroll normally at either end of the carousel.
     if(event.deltaY>0 ? remaining<=1 : row.scrollLeft<=1)return;
     if(!event.cancelable)return;
     event.preventDefault();
     const unit=event.deltaMode===1?16:event.deltaMode===2?row.clientWidth:1;
     row.scrollLeft+=event.deltaY*unit;
   }
   row.addEventListener('wheel',scrollWithWheel,{passive:false});
   return()=>row.removeEventListener('wheel',scrollWithWheel);
 },[category,viewAll]);
 useEffect(()=>{
   const currentRequest=++requestId.current;
   let active=true,retryTimer;
   let retryDelay=3000;

   const recent=recentPhotos(category);
   if(recent){
     setPhotos(recent);
     setError('');
     setLoading(false);
     setLoadingMore(false);
     return;
   }
   setPhotos([]);
   setPage(1);
   setHasMore(false);
   setError('');
   setLoading(true);
   setLoadingMore(false);
   if(STATIC_GALLERY){
     setPhotos(category==='all'?saved:saved.filter(photo=>photo.category===category));
     setLoading(false);
     return()=>{active=false;clearTimeout(retryTimer)};
   }
   async function loadFirstPage(){
     try{
       const query=new URLSearchParams({page:'1',limit:String(PHOTO_PAGE_SIZE)});
       if(category!=='all')query.set('category',category);
       const latest=photoPage(await api(`/api/photos?${query}`),{
         page:1,
         limit:PHOTO_PAGE_SIZE,
         category:category==='all'?undefined:category,
       });
       if(!active||currentRequest!==requestId.current)return;
       completeGallery.current=category==='all' && !latest.hasMore && latest.total===latest.photos.length
         ? {time:Date.now(),photos:latest.photos} : null;
       setPhotos(latest.photos);
       setPage(latest.page);
       setHasMore(latest.hasMore);
       setError('');
       retryDelay=3000;
     }catch{
       if(!active||currentRequest!==requestId.current)return;
       setPhotos(category==='all'?saved:saved.filter(photo=>photo.category===category));
       setHasMore(false);
       setError('The photo service is unavailable. Showing the saved project photos.');
       retryTimer=setTimeout(loadFirstPage,retryDelay);
       retryDelay=Math.min(retryDelay*2,60000);
     }finally{
       if(active&&currentRequest===requestId.current)setLoading(false);
     }
   }
   loadFirstPage();
   return()=>{active=false;clearTimeout(retryTimer)};
 },[category]);
 async function loadMore(){
   if(loadingMore||!hasMore)return;
   const currentRequest=requestId.current;
   setLoadingMore(true);
   setError('');
   try{
     const query=new URLSearchParams({page:String(page+1),limit:String(PHOTO_PAGE_SIZE)});
     if(category!=='all')query.set('category',category);
     const result=photoPage(await api(`/api/photos?${query}`),{
       page:page+1,
       limit:PHOTO_PAGE_SIZE,
       category:category==='all'?undefined:category,
     });
     if(currentRequest!==requestId.current)return;
     setPhotos(current=>{
       const existing=new Set(current.map(photo=>photo.id));
       return [...current,...result.photos.filter(photo=>!existing.has(photo.id))];
     });
     setPage(result.page);
     setHasMore(result.hasMore);
   }catch(loadError){
     if(currentRequest===requestId.current)setError(loadError.message);
   }finally{
     if(currentRequest===requestId.current)setLoadingMore(false);
   }
 }
 const categoryGroupedPhotos=useMemo(()=>photos.slice().sort((a,b)=>(categoryPosition[a.category]??Number.MAX_SAFE_INTEGER)-(categoryPosition[b.category]??Number.MAX_SAFE_INTEGER)),[photos]);
 const shown=category==='all'?categoryGroupedPhotos:photos;
 const viewerPhotos=viewAll?categoryGroupedPhotos:shown;
 const wa='https://wa.me/919160150042?text='+encodeURIComponent('Hello, please send me '+(cats[category]||'')+' decoration photos.');
 const loadMoreButton=hasMore&&<button className="gallery-action view-all-button" onClick={loadMore} disabled={loadingMore}>{loadingMore?'Loading...':'Load more photos'}</button>;
 function chooseCategory(nextCategory){
   setViewAll(false);
   setViewer(-1);
   if(nextCategory===category)return;
   const recent=recentPhotos(nextCategory);
   setCategory(nextCategory);
   setPhotos(recent || []);
   setPage(1);
   setHasMore(false);
   setLoading(!recent);
 }
 if(viewAll)return <section id="gallery" className="all-gallery-page" aria-label="All decoration photos">
   {error&&<p className="photo-status" role="status">{error}</p>}
   <div className="all-gallery-heading"><button className="gallery-action back-to-gallery" onClick={()=>setViewAll(false)}>← Back to gallery</button><h2>All Decoration Photos</h2></div>
   <div className="photo-list">{categoryGroupedPhotos.map((photo,i)=><button key={photo.id} onClick={()=>setViewer(i)}><img src={photo.small||photo.file} alt={photo.title} decoding="async" fetchPriority={i===0?'high':'auto'} loading={i<2?'eager':'lazy'}/></button>)}</div>
   {loading&&!photos.length&&<p role="status">Loading photos...</p>}
   {!loading&&!photos.length&&<div className="empty"><p>{error||'No decoration photos yet.'}</p></div>}
   {loadMoreButton}
   {viewer>=0&&<Viewer photos={viewerPhotos} index={viewer} onClose={()=>setViewer(-1)} onMove={step=>setViewer(index=>(index+step+viewerPhotos.length)%viewerPhotos.length)}/>}
 </section>;
 return <>
   <nav className="cats" aria-label="Categories">
     <button className="cat" data-cat="all" aria-pressed={category==='all'} onClick={()=>{chooseCategory('all');horizontalList.current?.scrollTo({left:0,behavior:'auto'})}}><CategoryIcon category="all"/><span>All</span></button>
     {Object.entries(cats).map(([key,name])=><button key={key} className="cat" data-cat={key} aria-pressed={category===key} onClick={()=>{chooseCategory(key);document.querySelector('#gallery')?.scrollIntoView({block:'start'})}}><CategoryIcon category={key}/><span>{name}</span></button>)}
   </nav>
   <section id="gallery" aria-label="Decoration gallery">
     {error&&<p className="photo-status" role="status">{error}</p>}
     {loading&&!photos.length&&<p role="status">Loading photos...</p>}
     {category==='all'?<>
       <div className="photo-list photo-list-horizontal" ref={horizontalList}>
         {shown.map((photo,i)=><button key={photo.id} onClick={()=>setViewer(i)}><img src={photo.small||photo.file} alt={photo.title} decoding="async" fetchPriority={i===0?'high':'auto'} loading={i<2?'eager':'lazy'}/></button>)}
       </div>
       <button className="gallery-action view-all-button" onClick={()=>setViewAll(true)}>View All Photos</button>
     </>:<div className="photo-list">
       {shown.map((photo,i)=><button key={photo.id} onClick={()=>setViewer(i)}><img src={photo.small||photo.file} alt={photo.title} decoding="async" fetchPriority={i===0?'high':'auto'} loading={i<2?'eager':'lazy'}/></button>)}
     </div>}
     {!loading&&!shown.length&&<div className="empty"><p>{error||`${cats[category]||'Decoration'} photos are coming soon.`}</p><a href={wa} target="_blank" rel="noreferrer">Ask for photos on WhatsApp</a></div>}
     {loadMoreButton}
   </section>
   {viewer>=0&&<Viewer photos={viewerPhotos} index={viewer} onClose={()=>setViewer(-1)} onMove={step=>setViewer(index=>(index+step+viewerPhotos.length)%viewerPhotos.length)}/>}
 </>;
}
function Home(){return <main className="page"><Header/><Gallery/><Contact/></main>}
export {Home};
